"""One identity per paired client. Only the owner credential can grant access."""

import hashlib
import json
import os
import secrets
import time
from typing import Literal
from urllib.parse import urlsplit

import qrcode
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

from core.access import allowed


class Grant(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=32)
    role: Literal["viewer", "operator"]
    entities: list[str] = Field(min_length=1, max_length=256)
    share_layout: bool = False


class Invitation(Grant):
    origin: str = Field(max_length=256)


class Redemption(BaseModel):
    code: str = Field(pattern=r"^[a-zA-Z0-9_-]{32}$")


def digest(secret):
    return hashlib.sha256(secret.encode()).hexdigest()


class Members:
    def __init__(self, path):
        self.path = path
        self.pending = {}
        self.records = json.loads(path.read_text()) if path.exists() else {}

    def save(self, records):
        tmp = self.path.with_suffix(".tmp")
        with os.fdopen(
            os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w"
        ) as f:
            json.dump(records, f, ensure_ascii=False)
        os.replace(tmp, self.path)
        self.records = records

    def identify(self, header):
        if allowed(header):
            return {"role": "owner"}
        if header.startswith("Bearer "):
            return self.records.get(digest(header[7:]))
        return None

    def list(self):
        return list(self.records.values())

    def invite(self, request):
        u = urlsplit(request.origin)
        if (
            u.scheme not in ("http", "https")
            or not u.hostname
            or u.username is not None
            or u.port == 0
            or request.origin != f"{u.scheme}://{u.netloc}"
            or "\\" in request.origin
            or not request.origin.isascii()
        ):
            raise ValueError("请输入中枢根地址")
        now = time.monotonic()
        self.pending = {k: v for k, v in self.pending.items() if v[0] > now}
        if len(self.pending) >= 32:
            raise ValueError("待使用的邀请过多，请稍后再试")
        code = secrets.token_urlsafe(24)
        grant = request.model_dump(exclude={"origin"})
        self.pending[digest(code)] = (now + 180, grant)
        link = request.origin + "/#pair=" + code
        qr = qrcode.QRCode(box_size=1)
        qr.add_data(link)
        return {"link": link, "qr": qr.get_matrix(), "expires_in": 180}

    def redeem(self, code):
        pending = self.pending.pop(digest(code), None)
        if not pending or pending[0] <= time.monotonic():
            raise HTTPException(401, "邀请已失效，请重新生成")
        secret = secrets.token_urlsafe(32)
        member = dict(pending[1], id=secrets.token_hex(12))
        self.save({**self.records, digest(secret): member})
        return {"token": secret}

    def change(self, member_id, grant=None):
        records = self.records.copy()
        key = next((k for k, row in records.items() if row["id"] == member_id), None)
        if not key:
            raise HTTPException(404, "成员不存在")
        if grant:
            records[key] = dict(grant.model_dump(), id=member_id)
        else:
            del records[key]
        self.save(records)


def visible(state, member):
    role = member["role"]
    state["role"] = role
    if role == "owner":
        return state
    ids = set(member["entities"])
    state.update(
        scenes=[],
        events=[],
        llm=False,
        missing=[],
        read_only=state["read_only"] or role == "viewer",
    )
    state["devices"] = [d for d in state["devices"] if d["entity_id"] in ids]
    if state["read_only"]:
        for device in state["devices"]:
            device["capabilities"] = []
    if not member["share_layout"]:
        state.pop("layout", None)
        state.pop("layout_revision", None)
    elif state.get("layout"):
        layout = state["layout"]
        state["layout"] = dict(
            layout, bindings=[b for b in layout["bindings"] if b["entity_id"] in ids]
        )
    return state
