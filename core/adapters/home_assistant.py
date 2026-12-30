"""Home Assistant and the isolated sample home expose the same device contract."""

import asyncio
import re
from copy import deepcopy
from urllib.parse import urlsplit

import httpx

from core.config import settings
from core.devices import (
    HVAC_MODES,
    OFFLINE,
    OPENABLE,
    SmartHomeAdapter,
    make_device,
    matches,
    number,
    validate,
)


def sample_devices():
    return [
        make_device(
            "light.living_room_main",
            "客厅主灯",
            "on",
            {
                "brightness": 80,
                "supported_color_modes": ["color_temp"],
                "min_color_temp_kelvin": 2700,
                "max_color_temp_kelvin": 6500,
                "color_temp_kelvin": 4000,
            },
            "客厅",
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
            {
                "temperature": 26,
                "current_temperature": 24,
                "hvac_mode": "cool",
                "hvac_modes": ["cool", "heat", "auto", "dry", "fan_only", "off"],
                "min_temp": 16,
                "max_temp": 30,
                "target_temp_step": 0.5,
                "unit_of_measurement": "°C",
            },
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
            {
                "temperature": 25,
                "hvac_mode": "cool",
                "hvac_modes": ["cool", "dry", "fan_only", "off"],
                "unit_of_measurement": "°C",
            },
            "卧室",
        ),
        make_device("light.desk_lamp", "书桌台灯", "on", {"brightness": 65}, "书房"),
        make_device("fan.study", "循环扇", "off", {}, "书房"),
    ]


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
        elif action == "set_hvac_mode":
            item["state"] = value
            if value != "off":
                attrs["hvac_mode"] = value
        elif action == "set_color_temp":
            attrs["color_temp_kelvin"] = value
            item["state"] = "on"
            if attrs.get("brightness") == 0:
                attrs["brightness"] = 80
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


ENTITY_RE = re.compile(r"[a-z_]+\.[a-z0-9_]+")
DOMAINS = {
    "light",
    "switch",
    "climate",
    "fan",
    "media_player",
    "cover",
    "sensor",
    "binary_sensor",
    "scene",
    "lock",
}
SENSORS = {
    "temperature",
    "humidity",
    "illuminance",
    "occupancy",
    "motion",
    "presence",
    "opening",
    "window",
    "door",
}


def entity_ids(value):
    ids = {item.strip() for item in value.split(",") if item.strip()}
    if (value.strip() and not ids) or not all(ENTITY_RE.fullmatch(k) for k in ids):
        raise ValueError("请用英文逗号分隔完整的实体 ID，不能使用通配符")
    return ids


def normalize(item, racks):
    if not isinstance(item, dict):
        return None
    eid = item.get("entity_id")
    if not isinstance(eid, str) or not ENTITY_RE.fullmatch(eid):
        return None
    domain = eid.partition(".")[0]
    a = item.get("attributes") or {}
    state = item.get("state")
    if domain not in DOMAINS or not isinstance(a, dict) or not isinstance(state, str):
        return None
    kind = a.get("device_class")
    if not isinstance(kind, str):
        kind = ""
    if domain in {"sensor", "binary_sensor"} and kind not in SENSORS:
        return None
    attrs = {
        k: a[k]
        for k in (
            "current_position",
            "temperature",
            "current_temperature",
            "min_temp",
            "max_temp",
            "min_color_temp_kelvin",
            "max_color_temp_kelvin",
            "color_temp_kelvin",
        )
        if number(a.get(k))
    }
    if kind:
        attrs["device_class"] = kind
    if isinstance(a.get("unit_of_measurement"), str):
        attrs["unit_of_measurement"] = a["unit_of_measurement"]
    flags = a.get("supported_features")
    if type(flags) == int and flags >= 0:
        attrs["supported_features"] = flags
    else:
        flags = 0
    if domain == "cover" and kind == "drying_rack" and eid not in racks:
        return None
    if (
        domain == "cover"
        and eid in racks
        and kind in {"", "blind", "curtain", "shade", "shutter"}
    ):
        # Some rack integrations expose a generic cover. No door or gate can opt in.
        attrs["device_class"] = "drying_rack"
    if domain == "climate":
        modes = (
            [mode for mode in HVAC_MODES if mode in a["hvac_modes"]]
            if isinstance(a.get("hvac_modes"), list)
            else []
        )
        attrs["hvac_modes"] = modes
        attrs["can_turn_off"] = bool(flags & 128) or "off" in modes
        attrs["can_turn_on"] = bool(flags & 256) or len(set(modes) - {"off"}) == 1
        if number(a.get("target_temp_step")) and a["target_temp_step"] >= 0.01:
            attrs["target_temp_step"] = a["target_temp_step"]
        if isinstance(a.get("hvac_action"), str):
            attrs["hvac_action"] = a["hvac_action"]
    if domain == "light":
        if isinstance(a.get("supported_color_modes"), list):
            attrs["supported_color_modes"] = [
                c for c in a["supported_color_modes"] if isinstance(c, str)
            ]
        if number(a.get("brightness")):
            attrs["brightness"] = round(100 * a["brightness"] / 255)
    name = a.get("friendly_name")
    d = make_device(eid, name if isinstance(name, str) and name else eid, state, attrs)
    if domain == "cover" and (
        not d["capabilities"]
        and state not in OFFLINE
        or attrs.get("device_class") not in OPENABLE
    ):
        return None
    if isinstance(item.get("last_updated"), str):
        d["last_updated"] = item["last_updated"]
    return d


def service_call(device, action, value):
    attrs = device["attributes"]
    payload = {"entity_id": device["entity_id"]}
    service = action
    if action == "set_brightness":
        service = "turn_on" if value else "turn_off"
        if value:
            payload["brightness_pct"] = round(value)
    elif action == "set_color_temp":
        service = "turn_on"
        payload["color_temp_kelvin"] = int(value)
    elif action == "set_temperature":
        payload["temperature"] = value
    elif action == "set_position":
        service = "set_cover_position"
        payload["position"] = round(value)
    elif action == "set_hvac_mode":
        payload["hvac_mode"] = value
    elif device["domain"] == "climate":
        flags = attrs.get("supported_features", 0)
        if action == "turn_off" and not flags & 128:
            service = "set_hvac_mode"
            payload["hvac_mode"] = "off"
        if action == "turn_on" and not flags & 256:
            service = "set_hvac_mode"
            payload["hvac_mode"] = next(
                mode for mode in attrs["hvac_modes"] if mode != "off"
            )
    return service, payload


class RealHomeAssistantAdapter(SmartHomeAdapter):
    def __init__(
        self,
        base_url,
        token,
        entities="",
        drying_racks="",
        read_only=False,
        *,
        inventory=False,
    ):
        url = urlsplit(base_url)
        if (
            url.scheme not in {"http", "https"}
            or not url.hostname
            or url.username is not None
            or url.query
            or url.fragment
            or "\\" in base_url
            or url.port == 0
            or not base_url.isprintable()
            or " " in base_url
        ):
            raise ValueError("请检查 HA_URL，请勿附带凭据或查询参数")
        if not token or not token.isascii() or not token.isprintable() or " " in token:
            raise ValueError("请在中枢本机配置 HA_TOKEN")
        self.base_url = base_url.rstrip("/")
        self.headers = {"Authorization": "Bearer " + token}
        self.allowed = entity_ids(entities)
        self.racks = entity_ids(drying_racks)
        self.inventory = inventory
        self.read_only = read_only
        if any(not eid.startswith("cover.") for eid in self.racks):
            raise ValueError("晾衣架仅支持 cover 实体")

    def client(self):
        return httpx.AsyncClient(
            base_url=self.base_url + "/api/",
            headers=self.headers,
            timeout=httpx.Timeout(8, connect=4),
            trust_env=False,
        )

    def public(self, item):
        d = normalize(item, self.racks)
        if not d or self.allowed and d["entity_id"] not in self.allowed:
            return None
        if (
            d["domain"] == "lock"
            and not self.inventory
            and d["entity_id"] not in self.allowed
        ):
            return None
        if self.read_only:
            d["supported"] = d["capabilities"]
            d["capabilities"] = []
        return d

    async def read(self, client, eid=None):
        if eid is not None and (
            not ENTITY_RE.fullmatch(eid) or self.allowed and eid not in self.allowed
        ):
            return None
        response = await client.get("states/" + eid if eid else "states")
        if eid and response.status_code == 404:
            return None
        response.raise_for_status()
        try:
            raw = response.json()
        except ValueError:
            raise ValueError("未收到设备数据，请检查 Home Assistant 地址") from None
        if eid:
            d = self.public(raw)
            return d if d and d["entity_id"] == eid else None
        if not isinstance(raw, list):
            raise ValueError("Home Assistant 返回的设备列表格式异常")
        return [d for item in raw if (d := self.public(item))]

    async def list_devices(self):
        async with self.client() as client:
            return await self.read(client)

    async def submit(self, client, device, action, value):
        if self.read_only or self.inventory:
            raise ValueError("当前为只读接入，未发送指令")
        validate(device, action, value)
        service, payload = service_call(device, action, value)
        result = dict(mode="real", entity_id=device["entity_id"], action=action)
        try:
            response = await client.post(
                f"services/{device['domain']}/{service}", json=payload
            )
            response.raise_for_status()
        except httpx.TransportError:
            return dict(
                **result,
                ok=False,
                verification="unknown",
                message="发送中断，结果未知，请核对设备后再操作",
            )
        if action == "stop_cover" or device["domain"] == "scene":
            return dict(
                **result,
                ok=True,
                verification="accepted",
                message="服务已接收，请确认实际效果",
            )
        return dict(
            **result, ok=True, verification="pending", message="服务已接收，状态待确认"
        )

    async def confirm(self, client, targets):
        pending = {
            res["entity_id"]: (res, value)
            for res, value in targets
            if res["verification"] == "pending"
        }
        if not pending:
            return
        try:
            async with asyncio.timeout(3):
                for delay in (0, 0.25, 0.5, 1):
                    await asyncio.sleep(delay)
                    if len(pending) == 1:
                        eid = next(iter(pending))
                        current = {eid: await self.read(client, eid)}
                    else:
                        current = {d["entity_id"]: d for d in await self.read(client)}
                    for eid, (result, value) in list(pending.items()):
                        d = current.get(eid)
                        if not d or d["state"] in OFFLINE:
                            result.update(
                                verification="unavailable",
                                message="服务已接收，设备暂不可用",
                            )
                        elif matches(d, result["action"], value):
                            result.update(
                                verification="matched",
                                message="回读状态与目标一致",
                                device=d,
                            )
                            del pending[eid]
                        else:
                            result.update(
                                verification="pending", message="服务已接收，状态待确认"
                            )
                    if not pending:
                        return
        except (TimeoutError, httpx.HTTPError, ValueError):
            for result, _ in pending.values():
                result.update(
                    verification="unavailable", message="服务已接收，暂时无法回读"
                )

    async def execute(self, entity_id, action, value=None):
        async with self.client() as client:
            device = await self.read(client, entity_id)
            result = await self.submit(client, device, action, value)
            await self.confirm(client, [(result, value)])
            return result

    async def execute_many(self, actions):
        # Keep dispatch order, poll as a group, never repeat a POST after a timeout.
        async with self.client() as client:
            devices = {d["entity_id"]: d for d in await self.read(client)}
            targets = []
            for cmd in actions:
                eid = cmd["entity_id"]
                value = cmd.get("value")
                try:
                    result = await self.submit(
                        client, devices.get(eid), cmd["action"], value
                    )
                except (ValueError, httpx.HTTPError):
                    result = dict(entity_id=eid, ok=False, verification="failed")
                targets.append((result, value))
            await self.confirm(client, targets)
            return [res for res, _ in targets]


def create_ha_adapter():
    if settings.ha_mode == "real":
        return RealHomeAssistantAdapter(
            settings.ha_url,
            settings.ha_token,
            settings.ha_entities,
            settings.ha_drying_racks,
            settings.ha_read_only,
        )
    return MockHomeAssistantAdapter()
