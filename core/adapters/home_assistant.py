"""Home Assistant and the isolated sample home expose the same device contract."""

from abc import ABC, abstractmethod
from copy import deepcopy
from typing import Any

import httpx

from core.config import settings


def capabilities(domain, attrs):
    if domain == "cover":
        # Never treat garage doors or gates as window coverings.
        if attrs.get("device_class") not in {"blind", "curtain", "shade", "shutter"}:
            return []
        flags = attrs.get("supported_features", 0)
        return [
            op
            for bit, op in [
                (1, "open_cover"),
                (2, "close_cover"),
                (4, "set_position"),
                (8, "stop_cover"),
            ]
            if flags & bit
        ]
    if domain == "scene":
        return ["turn_on"]
    actions = (
        ["turn_on", "turn_off"]
        if domain in {"light", "switch", "fan", "climate"}
        else []
    )
    if domain == "light" and (
        attrs.get("brightness") is not None
        or set(attrs.get("supported_color_modes") or []) - {"onoff", "unknown"}
    ):
        actions.append("set_brightness")
    if domain == "climate" and (
        attrs.get("temperature") is not None or attrs.get("supported_features", 0) & 1
    ):
        actions.append("set_temperature")
    return actions


def make_device(eid, name, state, attrs, room=""):
    domain = eid.split(".")[0]
    return dict(
        entity_id=eid,
        name=name,
        domain=domain,
        state=state,
        room=room,
        attributes=attrs,
        capabilities=capabilities(domain, attrs),
    )


def sample_devices():
    return [
        make_device(
            "light.living_room_main", "客厅主灯", "on", {"brightness": 80}, "客厅"
        ),
        make_device(
            "cover.curtain",
            "落地窗帘",
            "open",
            {
                "current_position": 100,
                "device_class": "curtain",
                "supported_features": 15,
            },
            "客厅",
        ),
        make_device(
            "climate.living",
            "中央空调",
            "cool",
            {"temperature": 26, "current_temperature": 24, "hvac_mode": "cool"},
            "客厅",
        ),
        make_device("switch.tv", "电视", "off", {}, "客厅"),
        make_device(
            "binary_sensor.presence",
            "人体存在传感器",
            "on",
            {"device_class": "occupancy"},
            "客厅",
        ),
        make_device(
            "sensor.humidity",
            "湿度传感器",
            "48",
            {"unit_of_measurement": "%", "device_class": "humidity"},
            "客厅",
        ),
        make_device("light.bedside", "床头灯", "off", {"brightness": 30}, "卧室"),
        make_device(
            "climate.bedroom_ac",
            "卧室空调",
            "off",
            {"temperature": 25, "hvac_mode": "cool"},
            "卧室",
        ),
        make_device("light.desk_lamp", "书桌台灯", "on", {"brightness": 65}, "书房"),
        make_device("fan.study", "循环扇", "off", {}, "书房"),
    ]


def validate(device, action, value=None, check_online=True):
    if not device:
        raise ValueError("设备不存在，请重新同步")
    if (
        check_online
        and device["state"] in {"unavailable", "unknown"}
        and device["domain"] != "scene"
    ):
        raise ValueError(device["name"] + " 暂不可用")
    if action not in device["capabilities"]:
        raise ValueError(device["name"] + " 不支持此操作")
    if action in {"set_temperature", "set_position", "set_brightness"}:
        attrs = device["attributes"]
        lo, hi = (
            (attrs.get("min_temp", 16), attrs.get("max_temp", 30))
            if action == "set_temperature"
            else (0, 100)
        )
        if type(value) not in (int, float) or not lo <= value <= hi:
            raise ValueError(f"请输入 {lo} 到 {hi} 之间的数值")


class SmartHomeAdapter(ABC):
    @abstractmethod
    async def list_devices(self): ...

    @abstractmethod
    async def execute(self, entity_id: str, action: str, value: Any = None): ...


class MockHomeAssistantAdapter(SmartHomeAdapter):
    def __init__(self):
        self._entities = {item["entity_id"]: item for item in sample_devices()}

    async def list_devices(self):
        return deepcopy(list(self._entities.values()))

    async def execute(self, entity_id, action, value=None):
        item = self._entities.get(entity_id)
        if not item:
            item = next(
                (d for d in self._entities.values() if d["name"] == entity_id), None
            )
        validate(item, action, value)
        attrs = item["attributes"]
        if action == "turn_on":
            item["state"] = attrs.get("hvac_mode", "on")
            if attrs.get("brightness") == 0:
                attrs["brightness"] = 80
        elif action == "turn_off":
            item["state"] = "off"
        elif action == "set_temperature":
            attrs["temperature"] = value
            item["state"] = attrs.get("hvac_mode", "cool")
        elif action == "set_brightness":
            attrs["brightness"] = round(value)
            item["state"] = "on" if value else "off"
        elif action != "stop_cover":
            position = {"open_cover": 100, "close_cover": 0}.get(action, value)
            attrs["current_position"] = round(position)
            item["state"] = "open" if position else "closed"
        return dict(
            ok=True, mode="mock", device=deepcopy(item), message=f"已更新{item['name']}"
        )


class RealHomeAssistantAdapter(SmartHomeAdapter):
    def __init__(self, base_url, token):
        self.base_url = base_url.rstrip("/")
        self.headers = {"Authorization": f"Bearer {token}"}
        self.known = {}

    async def list_devices(self):
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(self.base_url + "/api/states", headers=self.headers)
            resp.raise_for_status()
        devices = []
        for item in resp.json():
            eid = item["entity_id"]
            domain = eid.partition(".")[0]
            attrs = item.get("attributes") or {}
            if domain not in {
                "light",
                "switch",
                "climate",
                "fan",
                "media_player",
                "cover",
                "sensor",
                "binary_sensor",
                "scene",
            }:
                continue
            if domain in {"sensor", "binary_sensor"} and attrs.get(
                "device_class"
            ) not in {
                "temperature",
                "humidity",
                "illuminance",
                "occupancy",
                "motion",
                "presence",
                "opening",
                "window",
            }:
                continue
            if domain == "cover" and not capabilities(domain, attrs):
                continue
            public = {
                key: attrs[key]
                for key in (
                    "brightness",
                    "supported_color_modes",
                    "current_position",
                    "device_class",
                    "supported_features",
                    "temperature",
                    "current_temperature",
                    "min_temp",
                    "max_temp",
                    "unit_of_measurement",
                )
                if attrs.get(key) is not None
            }
            if domain == "light" and "brightness" in public:
                public["brightness"] = round(100 * public["brightness"] / 255)
            devices.append(
                make_device(
                    eid, attrs.get("friendly_name") or eid, item["state"], public
                )
            )
        self.known = {d["entity_id"]: d for d in devices}
        return devices

    async def execute(self, entity_id, action, value=None):
        if entity_id not in self.known:
            await self.list_devices()
        device = self.known.get(entity_id)
        validate(device, action, value)
        domain = device["domain"]
        payload = {"entity_id": entity_id}
        service = action
        if action == "set_brightness":
            service = "turn_on" if value else "turn_off"
            if value:
                payload["brightness_pct"] = round(value)
        elif action == "set_temperature":
            payload["temperature"] = value
        elif action == "set_position":
            service = "set_cover_position"
            payload["position"] = round(value)
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(
                f"{self.base_url}/api/services/{domain}/{service}",
                headers=self.headers,
                json=payload,
            )
            resp.raise_for_status()
        return dict(
            ok=True,
            mode="real",
            entity_id=entity_id,
            action=action,
            message="已发送至 Home Assistant",
        )


def create_ha_adapter():
    if settings.ha_mode == "real":
        if not settings.ha_token:
            raise RuntimeError("HA_MODE=real 需要配置 HA_TOKEN")
        return RealHomeAssistantAdapter(settings.ha_url, settings.ha_token)
    return MockHomeAssistantAdapter()


ha_adapter = create_ha_adapter()
