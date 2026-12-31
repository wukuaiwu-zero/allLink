"""Shared subset of AllLinkScan v1. No photos, paths, camera metadata or arbitrary extras."""

from math import pi
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from core.catalog import MODEL_KEYS

Label = Annotated[str, Field(min_length=1, max_length=200)]
Coord = Annotated[float, Field(ge=-500, le=500)]
Angle = Annotated[float, Field(ge=-2 * pi, le=2 * pi)]


class Geometry(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, allow_inf_nan=False)
    id: Label
    kind: Label
    x: Coord
    y: Coord
    z: Coord
    w: float = Field(ge=0.001, le=100)
    d: float = Field(ge=0, le=100)
    h: float = Field(ge=0.001, le=30)
    yaw: Angle


Point = tuple[Coord, Coord]


class RoomGeometry(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    id: Label
    name: Label
    floors: list[Annotated[list[Point], Field(min_length=3, max_length=64)]] = Field(
        min_length=1, max_length=1
    )
    walls: list[Geometry] = Field(min_length=3, max_length=512)
    openings: list[Geometry] = Field(max_length=512)
    objects: list[Geometry] = Field(max_length=512)

    @property
    def edges(self):
        p = self.floors[0]
        return zip(p, p[1:] + p[:1])

    def contains(self, x, z):
        return (
            sum(
                (v > z) != (b > z) and x < (a - u) * (z - v) / (b - v) + u
                for (u, v), (a, b) in self.edges
            )
            % 2
            == 1
        )


class Survey(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    format: Literal["AllLinkScan"]
    version: Literal[1]
    unit: Literal["m"]
    id: Label
    rooms: list[RoomGeometry] = Field(min_length=1, max_length=64)


class Binding(BaseModel):
    entity_id: Label
    room_id: Label
    model: str = Field(pattern=r"^[a-z0-9_-]{1,50}$")
    x: Coord
    z: Coord
    base: float = Field(ge=0, le=30)
    yaw: Angle


class Layout(BaseModel):
    survey: Survey
    bindings: list[Binding] = Field(max_length=256)

    @model_validator(mode="after")
    def check_rooms(self):
        rooms = {r.id: r for r in self.survey.rooms}
        if len(rooms) != len(self.survey.rooms):
            raise ValueError("房间编号重复")
        size = 0
        for room in rooms.values():
            size += (
                len(room.walls)
                + len(room.objects)
                + len(room.openings)
                + len(room.floors[0])
            )
            if (
                size > 3000
                or any(w.kind != "wall" for w in room.walls)
                or any(
                    o.kind not in {"opening", "door", "window"} for o in room.openings
                )
            ):
                raise ValueError("请检查户型大小、墙或开口")
            if abs(sum(x * b - z * a for (x, z), (a, b) in room.edges)) < 0.4:
                raise ValueError("房间轮廓无效")
        ids = set()
        for b in self.bindings:
            if (
                b.model not in MODEL_KEYS
                or b.entity_id in ids
                or b.room_id not in rooms
                or not rooms[b.room_id].contains(b.x, b.z)
            ):
                raise ValueError("请将设备放在房间内，每台设备只可绑定一次")
            ids.add(b.entity_id)
        return self


class Publication(BaseModel):
    revision: int = Field(ge=0)
    layout: Layout | None
