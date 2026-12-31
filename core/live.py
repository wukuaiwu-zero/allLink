"""Single-worker invalidation channel. State is always fetched through the scoped API."""

import asyncio
import ipaddress
import json
import logging
import socket
from contextlib import asynccontextmanager

from websockets.asyncio.client import connect
from websockets.exceptions import WebSocketException
from zeroconf import ServiceInfo
from zeroconf.asyncio import AsyncZeroconf

log = logging.getLogger("alllink.live")


class DirectConnection(connect):
    # The HA auth frame must never be sent to a redirect target.
    def process_redirect(self, exc):
        return exc


class Changes:
    def __init__(self):
        self.watchers = set()

    def notify(self):
        for event in self.watchers:
            event.set()


async def subscribe(ws, adapter, notify):
    async with asyncio.timeout(12):
        if json.loads(await ws.recv())["type"] != "auth_required":
            raise ValueError
        await ws.send(
            json.dumps(
                {"type": "auth", "access_token": adapter.headers["Authorization"][7:]}
            )
        )
        if json.loads(await ws.recv())["type"] != "auth_ok":
            raise ValueError
        await ws.send(
            json.dumps(
                {"id": 1, "type": "subscribe_events", "event_type": "state_changed"}
            )
        )
        if not json.loads(await ws.recv()).get("success"):
            raise ValueError
    notify()
    async for raw in ws:
        message = json.loads(raw)
        if message.get("type") != "event" or message.get("id") != 1:
            continue
        data = message["event"]["data"]
        if any(adapter.public(data.get(k)) for k in ("new_state", "old_state")):
            notify()


async def listen(adapter, notify):
    address = "ws" + adapter.base_url[4:] + "/api/websocket"
    delay = 1
    while True:
        try:
            async with DirectConnection(
                address, proxy=None, max_size=4 * 1024 * 1024
            ) as ws:
                await subscribe(ws, adapter, notify)
                delay = 1
        except (
            OSError,
            WebSocketException,
            ValueError,
            KeyError,
            TypeError,
            AttributeError,
        ):
            log.warning(
                "Home Assistant 事件连接中断，%s 秒后重试，保留 HTTP 同步", delay
            )
        await asyncio.sleep(delay)
        delay = min(delay * 2, 60)


@asynccontextmanager
async def advertise(settings):
    ip = settings.hub_advertise_ip.strip()
    if not ip:
        yield
        return
    service = "_alllink._tcp.local."
    host = socket.gethostname().split(".")[0][:40]
    address = ipaddress.IPv4Address(ip)
    if not address.is_private or address.is_loopback or address.is_unspecified:
        raise ValueError("HUB_ADVERTISE_IP 需要局域网 IPv4 地址")
    info = ServiceInfo(
        service,
        f"AllLink {host}.{service}",
        addresses=[address.packed],
        port=settings.hub_port,
        server=host + ".local.",
        properties={"api": "1"},
    )
    publisher = AsyncZeroconf(interfaces=[ip])
    try:
        await publisher.async_register_service(info, allow_name_change=True)
        yield
    finally:
        await publisher.async_close()
