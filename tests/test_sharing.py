"""Role boundaries, layout persistence and Xiaomi-like HA event contract, on loopback only."""

import asyncio
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from core import main
from core.access import token
from core.adapters.home_assistant import (
    MockHomeAssistantAdapter,
    RealHomeAssistantAdapter,
)
from core.catalog import CATALOG
from core.live import subscribe
from core.members import Members
from core.scenes import Household

LAMP = "light.living_room_main"
PUBLIC = {"Authorization": ""}
OWNER = {"Authorization": "Bearer " + token}
GRANT = {"name": "家人", "role": "viewer", "entities": [LAMP], "share_layout": True}
COMMAND = {"entity_id": LAMP, "action": "turn_off"}


@pytest.fixture
def hub(tmp_path, monkeypatch):
    adapter = MockHomeAssistantAdapter()
    monkeypatch.setattr(
        main, "house", Household(adapter, tmp_path / "house.json", True)
    )
    monkeypatch.setattr(main, "ha_adapter", adapter)
    monkeypatch.setattr(main, "members", Members(tmp_path / "members.json"))
    with TestClient(main.app, headers=OWNER) as c:
        yield c


def invite(hub, grant=GRANT):
    r = hub.post("/api/v1/invite", json={**grant, "origin": "http://127.0.0.1:8000"})
    assert r.status_code == 200 and token not in r.text
    assert len(r.json()["qr"]) > 20
    return r.json()["link"].split("#pair=")[1]


def member(hub, grant=GRANT):
    code = invite(hub, grant)

    def use():
        return hub.post("/api/v1/redeem", headers=PUBLIC, json={"code": code})

    result = use().json()
    assert use().status_code == 401
    assert result["token"] not in main.members.path.read_text()
    return {"Authorization": "Bearer " + result["token"]}


def test_roles(hub):
    viewer = member(hub)
    reader = Members(main.members.path)
    assert reader.identify(viewer["Authorization"])["role"] == "viewer"
    for url in ("/api/v1/state", "/api/smart-home/devices"):
        state = hub.get(url, headers=viewer).json()
        assert [d["entity_id"] for d in state["devices"]] == [LAMP]
        assert not state["devices"][0]["capabilities"]
    assert (
        hub.post("/api/smart-home/command", headers=viewer, json=COMMAND).status_code
        == 403
    )
    key = hub.get("/api/v1/members").json()["members"][0]["id"]
    assert hub.put(
        "/api/v1/members/" + key, json={**GRANT, "role": "operator"}
    ).is_success
    assert hub.post("/api/smart-home/command", headers=viewer, json=COMMAND).is_success
    for path in (
        "v1/invite",
        "v1/scenes/movie/run",
        "chat",
        "homepod/tts",
        "computers/command",
        "v1/scenes",
    ):
        assert hub.post("/api/" + path, headers=viewer, json={}).status_code == 403
    for eid in ("switch.tv", "电视", "scene.ha"):
        assert (
            hub.post(
                "/api/smart-home/command",
                headers=viewer,
                json={**COMMAND, "entity_id": eid},
            ).status_code
            == 403
        )
    state = hub.get("/api/v1/state", headers=viewer).json()
    assert not state["scenes"] and not state["events"] and not state["llm"]
    assert hub.delete("/api/v1/members/" + key).is_success
    assert hub.get("/api/v1/state", headers=viewer).status_code == 401


def test_expired_or_unsafe_invite(hub, monkeypatch):
    code = invite(hub)
    from types import SimpleNamespace

    import core.members

    monkeypatch.setattr(
        core.members, "time", SimpleNamespace(monotonic=lambda: float("inf"))
    )
    assert hub.post("/api/v1/redeem", json={"code": code}).status_code == 401
    for origin in ("http://user@localhost", "https://local/#ticket", "file:///"):
        assert (
            hub.post("/api/v1/invite", json={**GRANT, "origin": origin}).status_code
            == 422
        )
    assert (
        hub.post(
            "/api/v1/invite",
            json={**GRANT, "origin": "http://localhost", "entities": ["bad"]},
        ).status_code
        == 422
    )


def layout():
    corners = [[0, 0], [4, 0], [4, 3], [0, 3]]
    walls = [
        {
            "id": str(i),
            "kind": "wall",
            "x": x,
            "y": 1.4,
            "z": z,
            "w": width,
            "d": 0,
            "h": 2.8,
            "yaw": a,
        }
        for i, (x, z, width, a) in enumerate(
            [(2, 0, 4, 0), (4, 1.5, 3, 1.57), (2, 3, 4, 0), (0, 1.5, 3, 1.57)]
        )
    ]
    room = {
        "id": "A",
        "name": "新客厅",
        "floors": [corners],
        "objects": [],
        "openings": [],
        "walls": walls,
        "photos": [{"path": "private.jpg"}],
    }
    pins = [
        {
            "entity_id": eid,
            "room_id": "A",
            "model": key,
            "x": x,
            "z": 1,
            "base": 1,
            "yaw": 0,
        }
        for eid, key, x in [(LAMP, "ceiling", 1), ("switch.tv", "tv", 2)]
    ]
    return {
        "revision": 0,
        "layout": {
            "survey": {
                "format": "AllLinkScan",
                "version": 1,
                "unit": "m",
                "id": "my",
                "rooms": [room],
            },
            "bindings": pins,
        },
    }


def test_share_and_conflict(hub):
    viewer = member(hub)
    hidden = member(hub, {**GRANT, "share_layout": False})
    url = "/api/v1/layout"
    assert hub.put(url, headers=viewer, json=layout()).status_code == 403
    for change in (
        {"model": "../bad"},
        {"entity_id": "light.other"},
        {"room_id": "B"},
        {"x": 4.8},
        {"entity_id": "switch.tv"},
    ):
        invalid = layout()
        invalid["layout"]["bindings"][0].update(change)
        assert hub.put(url, json=invalid).status_code == 422
    assert hub.put(url, json=layout()).json()["revision"] == 1
    assert hub.put(url, json=layout()).status_code == 409
    assert "private.jpg" not in main.house.path.read_text()
    copy = Household(MockHomeAssistantAdapter(), main.house.path, True)
    assert copy.layout_revision == 1 and len(copy.layout["bindings"]) == 2
    state = hub.get("/api/v1/state", headers=viewer).json()
    assert state["devices"][0]["room"] == "新客厅"
    assert len(state["layout"]["bindings"]) == 1
    assert "layout" not in hub.get("/api/v1/state", headers=hidden).json()
    assert hub.put("/api/v1/room", json={"entity_id": LAMP, "room": "书房"}).is_success
    assert hub.get("/api/v1/state", headers=viewer).json()["layout"]["bindings"] == []
    assert hub.put(url, json={"revision": 2, "layout": None}).is_success
    assert hub.get("/api/v1/state").json()["layout"] is None


def test_events_and_revoke(hub):
    viewer = member(hub)
    with hub.websocket_connect("/ws/v1/changes") as ws:
        ws.send_json({"token": viewer["Authorization"][7:]})
        assert ws.receive_json() == {"type": "changed"}
        assert hub.post("/api/smart-home/command", json=COMMAND).is_success
        assert ws.receive_json() == {"type": "changed"}
        key = main.members.list()[0]["id"]
        hub.delete("/api/v1/members/" + key)
        with pytest.raises(WebSocketDisconnect) as e:
            ws.receive_json()
        assert e.value.code == 1008
    with hub.websocket_connect("/ws/v1/changes") as ws:
        ws.send_json({"token": "wrong"})
        with pytest.raises(WebSocketDisconnect):
            ws.receive_json()


def test_mijia_subscription():
    eid = "fan.xiaomi_air_purifier"
    adapter = RealHomeAssistantAdapter(
        "http://ha.invalid", "testing", entities=eid, read_only=True
    )

    class HA:
        replies = iter(
            [
                {"type": "auth_required"},
                {"type": "auth_ok"},
                {"type": "result", "success": True},
            ]
        )

        def __init__(self):
            self.sent = []

        async def send(self, msg):
            self.sent.append(json.loads(msg))

        async def recv(self):
            return json.dumps(next(self.replies))

        async def __aiter__(self):
            for entity in (eid, "light.private"):
                item = {
                    "entity_id": entity,
                    "state": "on",
                    "attributes": {"friendly_name": "米家空气净化器"},
                }
                yield json.dumps(
                    {"type": "event", "id": 1, "event": {"data": {"new_state": item}}}
                )

    ws = HA()
    updates = []
    asyncio.run(subscribe(ws, adapter, lambda: updates.append(1)))
    assert updates == [1, 1]
    assert ws.sent[0] == {"type": "auth", "access_token": "testing"}
    assert ws.sent[1]["event_type"] == "state_changed"
    assert not adapter.public({"entity_id": eid, "state": "on"})["capabilities"]


def test_reference_meshes():
    products = [d["product"] for d in CATALOG]
    assert len({p["brand"] for p in products}) >= 10
    native = json.loads(Path("clients/shared/meshes.json").read_text())
    assert len(native) == len(products) == 24
    assert all(
        p["key"] in native and min(p["mm"]) > 0 and p["source"].startswith("https://")
        for p in products
    )


def test_ha_loopback_reconnect_and_rest():
    """A simulated MIoT light changes outside AllLink, then HA closes the socket."""
    from aiohttp import web

    from core.live import listen

    async def exercise():
        entity = {
            "entity_id": "light.xiaomi_lamp",
            "state": "on",
            "attributes": {
                "friendly_name": "米家台灯",
                "brightness": 255,
                "supported_color_modes": ["brightness"],
            },
        }
        connections = []
        events = asyncio.Queue()

        async def states(request):
            assert request.headers["Authorization"] == "Bearer lab-only"
            return web.json_response([entity])

        async def websocket(request):
            ws = web.WebSocketResponse()
            await ws.prepare(request)
            await ws.send_json({"type": "auth_required"})
            assert await ws.receive_json() == {
                "type": "auth",
                "access_token": "lab-only",
            }
            await ws.send_json({"type": "auth_ok"})
            assert (await ws.receive_json())["event_type"] == "state_changed"
            connections.append(1)
            await ws.send_json({"id": 1, "type": "result", "success": True})
            entity["attributes"]["brightness"] = 85
            await ws.send_json(
                {"id": 1, "type": "event", "event": {"data": {"new_state": entity}}}
            )
            await ws.close()
            return ws

        app = web.Application()
        app.router.add_get("/api/states", states)
        app.router.add_get("/api/websocket", websocket)
        runner = web.AppRunner(app)
        await runner.setup()
        await web.TCPSite(runner, "127.0.0.1", 0).start()
        adapter = RealHomeAssistantAdapter(
            f"http://127.0.0.1:{runner.addresses[0][1]}", "lab-only", read_only=True
        )
        assert (await adapter.list_devices())[0]["attributes"]["brightness"] == 100
        listener = asyncio.create_task(listen(adapter, lambda: events.put_nowait(True)))
        try:
            async with asyncio.timeout(6):
                for _ in range(4):
                    await events.get()
            assert len(connections) == 2
            lamp = (await adapter.list_devices())[0]
            assert lamp["attributes"]["brightness"] == 33 and not lamp["capabilities"]
        finally:
            listener.cancel()
            await asyncio.gather(listener, return_exceptions=True)
            await runner.cleanup()

    asyncio.run(exercise())


def test_lan_advertisement(monkeypatch):
    """Inspect the DNS-SD record and shutdown without sending multicast packets."""
    from types import SimpleNamespace

    from core import live

    records = []
    settings = SimpleNamespace(hub_advertise_ip="", hub_port=8844)

    class Publisher:
        def __init__(self, interfaces):
            assert interfaces == ["192.168.1.10"]

        async def async_register_service(self, info, allow_name_change):
            assert allow_name_change
            records.append(info)

        async def async_close(self):
            records.append("closed")

    monkeypatch.setattr(live, "AsyncZeroconf", Publisher)

    async def exercise():
        async with live.advertise(settings):
            assert not records
        settings.hub_advertise_ip = "127.0.0.1"
        with pytest.raises(ValueError):
            async with live.advertise(settings):
                pytest.fail("Loopback should not be advertised")
        settings.hub_advertise_ip = "192.168.1.10"
        async with live.advertise(settings):
            (info,) = records
            assert info.type == "_alllink._tcp.local."
            assert info.port == 8844 and info.parsed_addresses() == ["192.168.1.10"]
            assert info.properties == {b"api": b"1"}
        assert records[-1] == "closed"

    asyncio.run(exercise())
