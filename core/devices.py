"""Vendor-neutral commands, validation and state checks shared by all adapters."""

from abc import ABC, abstractmethod
from math import isclose, isfinite
from typing import Any

HVAC_MODES = ("cool", "heat", "auto", "dry", "fan_only", "heat_cool", "off")
OFFLINE = {"unavailable", "unknown"}
OPENABLE = {"blind", "curtain", "shade", "shutter", "drying_rack"}


def number(value):
    return type(value) in (float, int) and abs(value) < 1e9 and isfinite(value)


def capabilities(domain, attrs):
    if domain == "cover":
        if attrs.get("device_class") not in OPENABLE:
            return []
        return [
            op
            for bit, op in (
                (1, "open_cover"),
                (2, "close_cover"),
                (4, "set_position"),
                (8, "stop_cover"),
            )
            if attrs.get("supported_features", 0) & bit
        ]
    if domain == "scene":
        return ["turn_on"]
    if domain == "climate":
        actions = []
        modes = attrs.get("hvac_modes", [])
        if attrs.get("can_turn_on", True):
            actions.append("turn_on")
        if attrs.get("can_turn_off", True):
            actions.append("turn_off")
        if modes:
            actions.append("set_hvac_mode")
        if number(attrs.get("temperature")) or attrs.get("supported_features", 0) & 1:
            actions.append("set_temperature")
        return actions
    actions = ["turn_on", "turn_off"] if domain in {"light", "switch", "fan"} else []
    if domain == "light":
        colors = attrs.get("supported_color_modes") or []
        if number(attrs.get("brightness")) or set(colors) - {"onoff", "unknown"}:
            actions.append("set_brightness")
        if (
            "color_temp" in colors
            and all(
                number(attrs.get(k))
                for k in ("min_color_temp_kelvin", "max_color_temp_kelvin")
            )
            and 0 < attrs["min_color_temp_kelvin"] < attrs["max_color_temp_kelvin"]
        ):
            actions.append("set_color_temp")
    return actions


def make_device(eid, name, state, attrs, room=""):
    domain = eid.partition(".")[0]
    return dict(
        entity_id=eid,
        name=name,
        domain=domain,
        state=state,
        room=room,
        attributes=attrs,
        capabilities=capabilities(domain, attrs),
    )


def validate(device, action, value=None, check_online=True):
    if not device:
        raise ValueError("设备不存在或未授权，请重新同步")
    if check_online and device["state"] in OFFLINE and device["domain"] != "scene":
        raise ValueError(device["name"] + " 暂不可用")
    if action not in device["capabilities"]:
        raise ValueError(device["name"] + " 不支持此操作")
    attrs = device["attributes"]
    if action == "set_hvac_mode":
        if value not in HVAC_MODES or value not in attrs["hvac_modes"]:
            raise ValueError("请选择设备支持的空调模式")
    elif action.startswith("set_"):
        lo, hi, step = 0, 100, 1
        if action == "set_temperature":
            lo, hi, step = (
                attrs.get("min_temp", 16),
                attrs.get("max_temp", 30),
                attrs.get("target_temp_step", 1),
            )
        if action == "set_color_temp":
            lo, hi = attrs["min_color_temp_kelvin"], attrs["max_color_temp_kelvin"]
        if not number(value) or not lo <= value <= hi:
            raise ValueError(f"请输入 {lo} 到 {hi} 之间的数值")
        steps = (value - lo) / step
        if not isclose(steps, round(steps), abs_tol=1e-6, rel_tol=0):
            raise ValueError(f"请以 {step} 为步长调整")
    elif value is not None:
        raise ValueError("该操作不接受额外参数")


def matches(device, action, value):
    """A match only describes the upstream state. Do not infer physical motion."""
    if not device or device["state"] in OFFLINE or device["domain"] == "scene":
        return False
    state, attrs = device["state"], device["attributes"]
    if action == "turn_on":
        return (
            state in (set(HVAC_MODES) - {"off"})
            if device["domain"] == "climate"
            else state == "on"
        )
    if action == "turn_off" or (action == "set_brightness" and value == 0):
        return state == "off"
    if action == "set_hvac_mode":
        return state == value
    if action == "set_temperature":
        return number(attrs.get("temperature")) and isclose(
            attrs["temperature"], value, abs_tol=1e-4
        )
    if action == "set_brightness":
        return state == "on" and attrs.get("brightness") == value
    if action == "set_color_temp":
        return (
            state == "on"
            and number(attrs.get("color_temp_kelvin"))
            and abs(attrs["color_temp_kelvin"] - value) <= 10
        )
    if action == "set_position":
        return (
            state not in ("opening", "closing")
            and attrs.get("current_position") == value
        )
    if action == "open_cover":
        return state == "open" and attrs.get("current_position", 100) == 100
    if action == "close_cover":
        return state == "closed" and attrs.get("current_position", 0) == 0
    return False


class SmartHomeAdapter(ABC):
    @abstractmethod
    async def list_devices(self): ...

    @abstractmethod
    async def execute(self, entity_id: str, action: str, value: Any = None): ...

    async def execute_many(self, actions):
        results = []
        for cmd in actions:
            try:
                result = await self.execute(**cmd)
                results.append(dict(result, entity_id=cmd["entity_id"]))
            except (ValueError, OSError):
                results.append(
                    dict(ok=False, verification="failed", entity_id=cmd["entity_id"])
                )
        return results
