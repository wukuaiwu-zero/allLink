"""Deterministic scene execution. Registered HA entities only, independent of LLM."""

import asyncio
import json
import logging
import os
import uuid
from collections import deque
from datetime import datetime

import httpx
from pydantic import BaseModel, ConfigDict, Field, field_validator

from core.access import data
from core.adapters.home_assistant import create_ha_adapter
from core.config import settings
from core.devices import validate
from core.live import Changes
from core.schemas import SmartDeviceCommandRequest

log = logging.getLogger("alllink.scenes")


class Scene(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=32)
    icon: str = Field(default="layers-3", max_length=32)
    actions: list[SmartDeviceCommandRequest] = Field(min_length=1, max_length=32)
    time: str = Field(default="", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$|^$")

    @field_validator("actions")
    @classmethod
    def distinct(cls, actions):
        if len({a.entity_id for a in actions}) != len(actions):
            raise ValueError("同一设备仅可设置一个动作")
        return actions


class Room(BaseModel):
    entity_id: str = Field(min_length=1, max_length=255)
    room: str = Field(max_length=24)


def sample_scenes():
    plans = [
        ("home", "回家", "house", 85, 100, False),
        ("movie", "观影", "clapperboard", 15, 0, True),
        ("night", "晚安", "moon", 0, 0, False),
        ("away", "离家", "door-open", 0, 0, False),
    ]
    scenes = {}
    for key, name, icon, level, position, tv in plans:
        actions = [
            dict(
                entity_id="light.living_room_main", action="set_brightness", value=level
            ),
            dict(entity_id="cover.curtain", action="set_position", value=position),
            dict(entity_id="switch.tv", action="turn_on" if tv else "turn_off"),
        ]
        if key in {"night", "away"}:
            actions += [
                dict(entity_id=e, action="turn_off")
                for e in ("light.desk_lamp", "climate.living", "fan.study")
            ]
        if key == "away":
            actions += [
                dict(entity_id=e, action="turn_off")
                for e in ("light.bedside", "climate.bedroom_ac")
            ]
        scenes[key] = Scene(name=name, icon=icon, actions=actions).model_dump()
    return scenes


class Household:
    def __init__(self, adapter, path, sample=False):
        self.adapter = adapter
        self.path = path
        self.sample = sample
        self.lock = asyncio.Lock()
        self.changes = Changes()
        info = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
        self.scenes = info.get("scenes", sample_scenes() if sample else {})
        self.layout = info.get("layout")
        self.layout_revision = info.get("layout_revision", 0)
        self.rooms = info.get("rooms", {})
        self.last = info.get("last", {})
        self.events = deque(info.get("events", []), maxlen=100)
        if sample:
            for device in info.get("devices", []):
                d = adapter._entities.get(device["entity_id"])
                if d:
                    d["state"] = device["state"]
                    d["attributes"].update(device["attributes"])

    def save(self):
        obj = dict(
            scenes=self.scenes,
            rooms=self.rooms,
            events=list(self.events),
            last=self.last,
            layout=self.layout,
            layout_revision=self.layout_revision,
        )
        if self.sample:
            obj["devices"] = list(self.adapter._entities.values())
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, self.path)
        self.changes.notify()

    def record(self, message, success=True):
        self.events.appendleft(
            dict(
                at=datetime.now().astimezone().isoformat(), message=message, ok=success
            )
        )
        self.save()

    async def state(self):
        devices = await self.adapter.list_devices()
        for d in devices:
            d["room"] = self.rooms.get(d["entity_id"], d["room"]) or "未分配"
        return dict(
            devices=devices,
            layout=self.layout,
            layout_revision=self.layout_revision,
            scenes=[dict(id=k, **v) for k, v in self.scenes.items()],
            events=list(self.events),
            mode="mock" if self.sample else "real",
            timezone=datetime.now().astimezone().tzname(),
            llm=bool(settings.llm_api_key),
            read_only=getattr(self.adapter, "read_only", False),
            missing=sorted(
                getattr(self.adapter, "allowed", set())
                - {d["entity_id"] for d in devices}
            ),
        )

    async def put_scene(self, scene, key=None):
        if getattr(self.adapter, "read_only", False):
            raise ValueError("只读接入，暂不能编辑场景")
        async with self.lock:
            if key and key not in self.scenes:
                raise ValueError("场景已删除")
            devices = {d["entity_id"]: d for d in await self.adapter.list_devices()}
            for action in scene.actions:
                validate(
                    devices.get(action.entity_id),
                    action.action,
                    action.value,
                    check_online=False,
                )
            key = key or uuid.uuid4().hex
            self.scenes[key] = scene.model_dump()
            self.record("保存场景 · " + scene.name)
            return dict(ok=True, id=key)

    async def execute(self, cmd):
        async with self.lock:
            try:
                result = await self.adapter.execute(**cmd.model_dump())
            except (ValueError, OSError, httpx.HTTPError):
                self.record("操作失败 · " + cmd.entity_id, False)
                raise
            confirmed = result.get("verification", "matched") == "matched"
            self.record(
                result["message"] + " · " + cmd.entity_id, True if confirmed else None
            )
            return result

    async def run(self, key, scheduled=False):
        if getattr(self.adapter, "read_only", False):
            raise ValueError("只读接入，未执行场景")
        async with self.lock:
            scene = self.scenes.get(key)
            if not scene:
                raise ValueError("场景不存在")
            results = await self.adapter.execute_many(scene["actions"])
            errors = [
                r["entity_id"] for r in results if r.get("verification") == "failed"
            ]
            pending = [
                r["entity_id"]
                for r in results
                if r.get("verification", "matched") not in {"matched", "failed"}
            ]
            message = ("定时 · " if scheduled else "") + scene["name"]
            if errors:
                message += " · 操作失败 " + "、".join(errors)
            if pending:
                message += " · 待确认 " + "、".join(pending)
            if not errors and not pending:
                message += " · 已执行" if self.sample else " · 回读状态一致"
            self.record(message, False if errors else None if pending else True)
            return dict(
                ok=all(r["ok"] for r in results),
                failed=errors,
                pending=pending,
                message=message,
            )

    async def tick(self, now):
        if getattr(self.adapter, "read_only", False):
            return
        day, minute = now.strftime("%Y-%m-%d"), now.strftime("%H:%M")
        for key in list(self.scenes):
            if (
                self.scenes.get(key, {}).get("time") == minute
                and self.last.get(key) != day
            ):
                self.last[key] = day
                self.save()
                await self.run(key, scheduled=True)

    async def schedule(self):
        while True:
            try:
                await self.tick(datetime.now())
            except Exception:
                log.exception("Failed to run daily scene")
            await asyncio.sleep(10)


ha_adapter = create_ha_adapter()
house = Household(
    ha_adapter, data / (settings.ha_mode + ".json"), settings.ha_mode == "mock"
)
