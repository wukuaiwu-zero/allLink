"""All tests run against isolated mock homes, never a user's integrations."""

import asyncio
import json
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from core import main
from core.access import token
from core.adapters.home_assistant import (
    MockHomeAssistantAdapter,
    RealHomeAssistantAdapter,
)
from core.llm import agent
from core.scenes import Household, Scene

AUTH = {"Authorization": "Bearer " + token}
LAMP = "light.living_room_main"
DIM = {"entity_id": LAMP, "action": "set_brightness", "value": 35}
PLAN = {"name": "阅读", "time": "19:03", "actions": [DIM]}


@pytest.fixture
def client(tmp_path, monkeypatch):
    adapter = MockHomeAssistantAdapter()
    home = Household(adapter, tmp_path / "test.json", True)
    monkeypatch.setattr(main, "house", home)
    monkeypatch.setattr(agent, "house", home)
    monkeypatch.setattr(main, "ha_adapter", adapter)
    with TestClient(main.app, headers=AUTH) as http:
        yield http


def test_public_and_auth():
    with TestClient(main.app) as anon:
        assert (Path(os.environ["DATA_DIR"]) / "hub-token").read_text() == token
        for url in ["/", "/static/app.js", "/sw.js", "/api/health"]:
            res = anon.get(url)
            assert res.status_code == 200 and token not in res.text
        assert anon.get("/api/v1/state").status_code == 401
        assert (
            anon.post(
                "/api/smart-home/command",
                headers={"Authorization": "Bearer wrong"},
                json=DIM,
            ).status_code
            == 401
        )
        with pytest.raises(WebSocketDisconnect):
            with anon.websocket_connect("/ws/agent/demo"):
                pass
        preflight = anon.options(
            "/api/v1/state",
            headers={
                "Origin": "null",
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "Authorization",
                "Access-Control-Request-Private-Network": "true",
            },
        )
        assert preflight.status_code == 200
        assert preflight.headers["access-control-allow-private-network"] == "true"


def test_bundled_demo_matches_hub(client):
    js = (Path(__file__).resolve().parents[1] / "static/assets/sample.js").read_text()
    sample = json.loads(js.split("=", 1)[1].strip().rstrip(";"))
    state = client.get("/api/v1/state").json()
    assert all(val == state[k] for k, val in sample.items())


def test_home_and_scenes(client):
    assert client.put(
        "/api/v1/room", json={"entity_id": LAMP, "room": "一楼"}
    ).is_success
    key = client.post("/api/v1/scenes", json={**PLAN, "time": ""}).json()["id"]
    url = "/api/v1/scenes/" + key
    assert client.put(url, json={**PLAN, "time": "", "name": "看书"}).is_success
    assert client.post(url + "/run").json()["ok"]
    home = client.get("/api/v1/state").json()
    assert home["devices"][0]["attributes"]["brightness"] == 35
    assert home["devices"][0]["room"] == "一楼"
    assert "看书" in home["events"][0]["message"]
    assert client.delete(url).is_success
    assert client.post(url + "/run").status_code == 422
    assert client.post("/api/chat", json={"message": "关灯"}).json()["actions"][0][
        "result"
    ]["ok"]
    saved = Household(MockHomeAssistantAdapter(), main.house.path, True)
    assert saved.adapter._entities[LAMP]["state"] == "off" and key not in saved.scenes
    assert saved.rooms[LAMP] == "一楼"


def test_validation_and_failure_reporting(client):
    for bad in [
        dict(DIM, value=-1),
        dict(DIM, value=True),
        dict(DIM, value=101),
        dict(DIM, entity_id="sensor.humidity"),
        dict(DIM, action="unlock"),
    ]:
        assert client.post("/api/smart-home/command", json=bad).status_code == 422
    for bad in [
        dict(PLAN, time="24:63"),
        dict(PLAN, actions=[]),
        dict(PLAN, actions=[DIM, DIM]),
    ]:
        assert client.post("/api/v1/scenes", json=bad).status_code == 422
    main.ha_adapter._entities[LAMP]["state"] = "unavailable"
    result = client.post("/api/v1/scenes/movie/run").json()
    assert result["failed"] == [LAMP] and not result["ok"]
    assert main.ha_adapter._entities["switch.tv"]["state"] == "on"
    assert not main.house.events[0]["ok"]


def test_schedule_restart_once_per_day(tmp_path):
    async def exercise():
        file = tmp_path / "home.json"
        h = Household(MockHomeAssistantAdapter(), file, True)
        await h.put_scene(Scene(**PLAN))
        await h.tick(datetime(2026, 1, 1, 19, 3))
        again = Household(MockHomeAssistantAdapter(), file, True)
        await again.tick(datetime(2026, 1, 1, 19, 3, 40))
        assert len(again.events) == 2
        await again.tick(datetime(2026, 1, 2, 19, 3))
        assert len(again.events) == 3 and again.events[0]["message"].startswith("定时")

    asyncio.run(exercise())


def test_ha_without_network(monkeypatch):
    calls = []

    def respond(req):
        assert req.headers["authorization"] == "Bearer local-test"
        if req.method == "GET":
            states = [
                dict(
                    entity_id=LAMP,
                    state="on",
                    attributes={"brightness": 89 if calls else 128},
                ),
                dict(
                    entity_id="cover.window",
                    state="open",
                    attributes={
                        "device_class": "curtain",
                        "current_position": 65 if len(calls) > 1 else 100,
                        "supported_features": 15,
                    },
                ),
                dict(
                    entity_id="cover.garage",
                    state="open",
                    attributes={"device_class": "garage", "supported_features": 15},
                ),
                dict(entity_id="lock.front", state="locked"),
            ]
            if req.url.path == "/api/states":
                return httpx.Response(200, json=states)
            return httpx.Response(
                200,
                json=next(
                    d for d in states if req.url.path == "/api/states/" + d["entity_id"]
                ),
            )
        calls.append((req.url.path, json.loads(req.content)))
        return httpx.Response(200, json=[])

    original = httpx.AsyncClient
    monkeypatch.setattr(
        httpx,
        "AsyncClient",
        lambda **kw: original(transport=httpx.MockTransport(respond), **kw),
    )

    async def exercise():
        a = RealHomeAssistantAdapter("http://ha.invalid", "local-test")
        devices = await a.list_devices()
        assert len(devices) == 2 and devices[0]["attributes"]["brightness"] == 50
        assert (await a.execute(**DIM))["verification"] == "matched"
        assert (await a.execute("cover.window", "set_position", 65))[
            "verification"
        ] == "matched"
        with pytest.raises(ValueError):
            await RealHomeAssistantAdapter(
                "http://ha.invalid", "local-test", "lock.front"
            ).execute("lock.front", "turn_on")
        with pytest.raises(ValueError):
            await a.execute("cover.garage", "open_cover")
        assert calls == [
            ("/api/services/light/turn_on", dict(entity_id=LAMP, brightness_pct=35)),
            (
                "/api/services/cover/set_cover_position",
                dict(entity_id="cover.window", position=65),
            ),
        ]

    asyncio.run(exercise())


def test_agent_reply(client):
    with client.websocket_connect(
        "/ws/agent/demo?name=test&os=windows", headers=AUTH
    ) as ws:
        assert client.get("/api/computers").json()["devices"][0]["name"] == "test"
        with ThreadPoolExecutor(1) as pool:
            future = pool.submit(
                client.post,
                "/api/computers/command",
                json={"target_device": "demo", "action": "mute"},
            )
            data = ws.receive_json()
            assert data["action"] == "mute"
            ws.send_json(
                {"request_id": data["request_id"], "type": "command_result", "ok": True}
            )
            assert future.result(timeout=5).json()["ok"]
    assert not client.get("/api/computers").json()["devices"]
