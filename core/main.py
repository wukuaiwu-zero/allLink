import asyncio
import inspect
import logging
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Any, Dict

import httpx
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from core.access import allowed
from core.config import settings
from core.llm.agent import run_ai_command
from core.plugins.homepod import homepod_plugin
from core.registry.devices import computer_registry
from core.scenes import Room, Scene, ha_adapter, house
from core.schemas import (
    ChatCommandRequest,
    ComputerCommandRequest,
    HomePodPlaybackRequest,
    HomePodTTSRequest,
    HomePodVolumeRequest,
    SmartDeviceCommandRequest,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("alllink.hub")

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"


@asynccontextmanager
async def lifespan(app):
    task = asyncio.create_task(house.schedule())
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


app = FastAPI(
    lifespan=lifespan,
    title="AllLink Hub 0.1",
    description="跨平台 AI 智能家居与音频中枢服务",
    version="0.1.10",
)


@app.middleware("http")
async def authorize(request: Request, call_next):
    path = request.scope["path"]
    if (
        path.startswith("/api/")
        and path != "/api/health"
        and not allowed(request.headers.get("authorization", ""))
    ):
        return JSONResponse({"detail": "配对密钥不正确"}, status_code=401)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    return response


@app.exception_handler(ValueError)
async def invalid(request, error):
    return JSONResponse({"detail": str(error)}, status_code=422)


@app.exception_handler(httpx.HTTPError)
async def upstream(request, error):
    message = "上游服务不可用，请检查地址和授权"
    if isinstance(error, httpx.HTTPStatusError) and error.response.status_code in {
        401,
        403,
    }:
        message = "上游授权失效，请在中枢本机检查访问令牌"
    elif isinstance(error, httpx.TimeoutException):
        message = "读取上游状态超时，请检查连接"
    return JSONResponse({"detail": message}, status_code=502)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    **(
        {"allow_private_network": True}
        if "allow_private_network" in inspect.signature(CORSMiddleware).parameters
        else {}
    ),
    allow_methods=["*"],
    allow_headers=["*"],
)

if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/", include_in_schema=False)
async def serve_web_ui():
    index_file = STATIC_DIR / "index.html"
    if not index_file.exists():
        raise HTTPException(status_code=404, detail="Web UI not found")
    return FileResponse(str(index_file))


@app.get("/sw.js", include_in_schema=False)
async def service_worker():
    return FileResponse(STATIC_DIR / "sw.js", media_type="text/javascript")


@app.get("/api/health")
async def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "version": "0.1.10",
    }


# ==================== 1. HomePod 控制接口 ====================


@app.get("/api/homepod/discover")
async def discover_homepods(timeout: int = 3):
    try:
        devices = await homepod_plugin.discover(timeout=timeout)
        return {"ok": True, "count": len(devices), "devices": devices}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/homepod/volume")
async def set_homepod_volume(req: HomePodVolumeRequest):
    try:
        return await homepod_plugin.set_volume(
            level=req.level, device_name=req.device_name
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/homepod/playback")
async def control_homepod_playback(req: HomePodPlaybackRequest):
    try:
        return await homepod_plugin.playback(
            action=req.action, device_name=req.device_name
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/homepod/tts")
async def homepod_tts(req: HomePodTTSRequest):
    try:
        return await homepod_plugin.speak(
            text=req.text, device_name=req.device_name, voice=req.voice
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


# ==================== 2. 电脑设备注册与控制接口 ====================


@app.get("/api/computers")
async def list_computers():
    return {"ok": True, "devices": computer_registry.list_devices()}


@app.post("/api/computers/command")
async def send_computer_command(req: ComputerCommandRequest):
    try:
        return await computer_registry.send_command(
            target_device=req.target_device,
            action=req.action,
            minutes=req.minutes,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.websocket("/ws/agent/{device_id}")
async def computer_agent_ws(websocket: WebSocket, device_id: str):
    """Windows / Mac mini 电脑代理通过此 WebSocket 注册并接收中枢指令"""
    if not allowed(websocket.headers.get("authorization", "")):
        await websocket.close(code=1008)
        return
    await websocket.accept()
    name = websocket.query_params.get("name", device_id)
    os_type = websocket.query_params.get("os", "unknown")

    computer_registry.register(
        device_id=device_id,
        name=name,
        os_type=os_type,
        websocket=websocket,
    )
    logger.info("PC Agent 已上线: %s (%s / %s)", device_id, name, os_type)

    try:
        while True:
            data = await websocket.receive_json()
            computer_registry.handle_agent_message(device_id, data)
    except WebSocketDisconnect:
        logger.info("PC Agent 已离线: %s", device_id)
    finally:
        computer_registry.unregister(device_id, websocket)


# ==================== 3. Home Assistant 适配器接口 ====================


@app.get("/api/smart-home/devices")
async def list_smart_home_devices():
    devices = await ha_adapter.list_devices()
    return {"ok": True, "mode": settings.ha_mode, "devices": devices}


@app.post("/api/smart-home/command")
async def control_smart_home_device(req: SmartDeviceCommandRequest):
    return await house.execute(req)


@app.get("/api/v1/state")
async def home_state():
    return await house.state()


@app.put("/api/v1/room")
async def assign_room(req: Room):
    if not any(
        d["entity_id"] == req.entity_id for d in await ha_adapter.list_devices()
    ):
        raise ValueError("设备不存在")
    house.rooms[req.entity_id] = req.room.strip()
    house.record("房间已更新 · " + req.entity_id)
    return {"ok": True}


@app.post("/api/v1/scenes")
async def new_scene(scene: Scene):
    return await house.put_scene(scene)


@app.put("/api/v1/scenes/{key}")
async def edit_scene(key: str, scene: Scene):
    return await house.put_scene(scene, key)


@app.delete("/api/v1/scenes/{key}")
async def delete_scene(key: str):
    if getattr(house.adapter, "read_only", False):
        raise ValueError("只读接入，暂不能修改场景")
    async with house.lock:
        if key not in house.scenes:
            raise ValueError("场景已删除")
        del house.scenes[key]
        house.last.pop(key, None)
        house.record("已删除场景")
        return {"ok": True}


@app.post("/api/v1/scenes/{key}/run")
async def run_scene(key: str):
    return await house.run(key)


# ==================== 4. AI 自然语言指令入口 ====================


@app.post("/api/chat")
async def ai_chat_command(req: ChatCommandRequest):
    try:
        result = await run_ai_command(message=req.message, source=req.source)
        return {"ok": True, **result}
    except Exception as exc:
        logger.exception("AI 指令执行异常")
        raise HTTPException(status_code=500, detail=str(exc)) from exc
