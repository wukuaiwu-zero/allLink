"""No live network, household credentials, or hardware required."""

import asyncio
import json
import os

import httpx
import pytest
from dotenv import dotenv_values

from core.adapters.home_assistant import RealHomeAssistantAdapter, normalize
from core.devices import validate
from scripts.ha_setup import choose, save_selection, watch

AC = "climate.hall"
ATTR = {
    "friendly_name": "测试空调",
    "supported_features": 385,
    "temperature": 25,
    "target_temp_step": 0.5,
    "min_temp": 16,
    "max_temp": 30,
    "hvac_modes": ["cool", "heat", "off"],
    "secret": "not public",
}


def state(**attrs):
    return dict(entity_id=AC, state="cool", attributes={**ATTR, **attrs})


class Lab(RealHomeAssistantAdapter):
    def __init__(self, handler, **options):
        super().__init__("http://lab.invalid", "lab", **options)
        self.handler = handler

    def client(self):
        return httpx.AsyncClient(
            base_url=self.base_url + "/api/",
            headers=self.headers,
            transport=httpx.MockTransport(self.handler),
        )


@pytest.mark.parametrize(
    "op,value",
    [
        ("set_hvac_mode", "dry"),
        ("set_temperature", 25.1),
        ("set_temperature", 15.5),
        ("set_temperature", True),
        ("turn_off", 1),
        ("set_temperature", "25"),
    ],
)
def test_only_advertised_actions(op, value):
    with pytest.raises(ValueError):
        validate(normalize(state(), set()), op, value)


def test_rack_requires_explicit_binding():
    eid = "cover.wash"

    def rack(kind):
        return dict(
            entity_id=eid,
            state="open",
            attributes={"device_class": kind, "supported_features": 11},
        )

    assert not normalize(rack(""), set())
    assert not normalize(rack("drying_rack"), set())
    for kind in ["garage", "door", "gate", "window"]:
        assert not normalize(rack(kind), {eid})
    assert normalize(rack(""), {eid})["capabilities"] == [
        "open_cover",
        "close_cover",
        "stop_cover",
    ]
    assert not normalize({"entity_id": "camera.front", "state": "idle"}, set())


@pytest.mark.parametrize("status", ["matched", "pending", "unknown", "unavailable"])
def test_one_post_and_distinct_readback_results(status):
    calls = []

    def reply(req):
        assert req.headers["authorization"] == "Bearer lab"
        calls.append(req.method)
        if req.method == "POST":
            assert req.url.path == "/api/services/climate/set_temperature"
            assert json.loads(req.content) == dict(entity_id=AC, temperature=24.5)
            if status == "unknown":
                raise httpx.ReadTimeout("test")
            return httpx.Response(200, json=[state(temperature=24.5)])
        assert req.url.path == "/api/states/" + AC
        if len(calls) > 2 and status == "unavailable":
            raise httpx.ConnectError("test")
        # HA may return a changed-state response before GET catches up.
        value = 24.5 if status == "matched" and len(calls) > 3 else 25
        return httpx.Response(200, json=state(temperature=value))

    result = asyncio.run(Lab(reply).execute(AC, "set_temperature", 24.5))
    assert calls.count("POST") == 1 and result["verification"] == status
    assert result["ok"] == (status != "unknown")
    if status == "matched":
        assert "secret" not in result["device"]["attributes"]
        assert calls == ["GET", "POST", "GET", "GET"]


def test_read_only_and_selected_entities():
    def get(req):
        assert req.method == "GET"
        if req.url.path == "/api/states":
            return httpx.Response(
                200, json=[state(), {"entity_id": "light.desk", "state": "on"}]
            )
        assert req.url.path.endswith(AC)
        return httpx.Response(200, json=state())

    async def exercise():
        adapter = Lab(get, entities=AC, read_only=True)
        devices = await adapter.list_devices()
        assert len(devices) == 1 and not devices[0]["capabilities"]
        with pytest.raises(ValueError):
            await adapter.execute(AC, "turn_on")
        for eid in ["light.desk", "all", "climate.*", "../config", ""]:
            with pytest.raises(ValueError):
                await Lab(get, entities=AC).execute(eid, "turn_on")
        with pytest.raises(ValueError):
            Lab(get, entities="light.*")

    asyncio.run(exercise())


def test_upstream_id_and_domain_must_match():
    a = Lab(
        lambda req: httpx.Response(
            200, json={"entity_id": "switch.other", "state": "on"}
        )
    )
    with pytest.raises(ValueError):
        asyncio.run(a.execute(AC, "turn_off"))


def test_command_modes_scene_and_lighting():
    light = {
        "entity_id": "light.hall",
        "state": "on",
        "attributes": {
            "supported_color_modes": ["color_temp"],
            "min_color_temp_kelvin": 2700,
            "max_color_temp_kelvin": 6000,
        },
    }
    climate = state()
    paths = []

    def handle(req):
        paths.append(req.url.path)
        if req.method == "GET":
            return httpx.Response(200, json=[climate, light])
        data = json.loads(req.content)
        if data["entity_id"] == AC:
            climate["state"] = data["hvac_mode"]
        else:
            light["attributes"]["color_temp_kelvin"] = data["color_temp_kelvin"]
        return httpx.Response(200, json=[])

    results = asyncio.run(
        Lab(handle).execute_many(
            [
                dict(entity_id=AC, action="set_hvac_mode", value="heat"),
                dict(entity_id="light.hall", action="set_color_temp", value=4500),
                dict(entity_id="lock.gate", action="turn_on"),
            ]
        )
    )
    assert paths == [
        "/api/states",
        "/api/services/climate/set_hvac_mode",
        "/api/services/light/turn_on",
        "/api/states",
    ]
    assert [r["verification"] for r in results] == ["matched", "matched", "failed"]


def test_setup_file_is_local_read_only_and_preserves_existing_keys(tmp_path):
    path = tmp_path / ".env"
    path.write_text(
        "# preserved\nHUB_TOKEN=existing\nHA_MODE=mock\nha_token=old\nHA_TOKEN=older\n"
    )
    ids = choose([state(), {"entity_id": "light.hall"}], "2，1")
    save_selection(path, "http://127.0.0.1:8123", "lab-test", ids)
    assert "# preserved" in path.read_text()
    assert dotenv_values(path) == dict(
        HUB_TOKEN="existing",
        HA_URL="http://127.0.0.1:8123",
        HA_TOKEN="lab-test",
        HA_MODE="real",
        HA_READ_ONLY="true",
        HA_ENTITIES="climate.hall,light.hall",
    )
    if os.name != "nt":
        assert path.stat().st_mode & 0o777 == 0o600
    before = path.read_bytes()
    with pytest.raises(ValueError):
        save_selection(path, "http://user:password@ha.invalid", "lab", ids)
    with pytest.raises(ValueError):
        save_selection(path, "http://ha.invalid", "lab", [])
    assert before == path.read_bytes()
    for indices in ("0", "-1", "3", "a"):
        with pytest.raises(ValueError):
            choose([state()], indices)


def test_watch_is_read_only(capsys):
    def reply(req):
        assert req.method == "GET"
        return httpx.Response(200, json=state())

    asyncio.run(watch(Lab(reply), AC, 0))
    output = capsys.readouterr().out
    assert "设定 25" in output and "not public" not in output
