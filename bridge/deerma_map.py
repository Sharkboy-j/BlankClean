"""Current map decoder for the DEERMA X90 Ultra (deerma.vacuum.a2505)."""

import base64
import json
import math
import struct

from lz4.block import LZ4BlockError, decompress
from xiaomi_vacuum_sdk.map import MapData, MapPoint, MapSegment, Quadrilateral, VirtualWall

TRACE = struct.Struct("<HHhB")
CANVAS = 800


def _header(encoded):
    header = json.loads(base64.b64decode(encoded, validate=True))
    if not isinstance(header, dict):
        raise ValueError("Invalid X90 header")
    return header


def _block(encoded, size):
    raw = decompress(base64.b64decode(encoded, validate=True), uncompressed_size=size)
    if len(raw) != size:
        raise ValueError("Размер блока карты не совпал с заголовком.")
    return raw


def _trace(encoded, mm):
    if not encoded:
        return ()
    try:
        header = _header(encoded)
        # When lz4Len is absent, totalCount gives the trace length in bytes on the X90.
        size = int(header.get("lz4Len") or header["totalCount"])
        if not 0 < size <= TRACE.size * 120000 or size % TRACE.size:
            return ()
        raw = _block(header["trace"], size)
    except (KeyError, TypeError, ValueError, LZ4BlockError):
        return ()
    # Bit 7 breaks the path. Modes 0, 1 and 2 represent different types of cleaning.
    return tuple(
        MapPoint((x + 1) * mm, -(y + 1) * mm, travel=bool(flags & 128) or (flags & 7) > 2)
        for x, y, _, flags in TRACE.iter_unpack(raw)
    )


def _position(pose, mm, robot=False):
    if isinstance(pose, str) and pose:
        pose = json.loads(pose)
    if not isinstance(pose, dict) or any(
        type(pose.get(axis)) not in (int, float) or not 0 <= pose[axis] < CANVAS for axis in ("x", "y")
    ) or (pose["x"] == 0 and pose["y"] == 0):
        return None
    a = pose.get("a")
    angle = math.degrees(a / 100) if robot and type(a) in (int, float) and -10000 <= a <= 10000 else None
    return MapPoint(pose["x"] * mm, -pose["y"] * mm, angle)


def _regions(text, mm, shape):
    for group in (text or "").split(";"):
        fields = group.split(",")
        if len(fields) != (4 if shape is VirtualWall else 8):
            continue
        try:
            coords = [int(n) for n in fields]
        except ValueError:
            continue
        if all(0 <= n <= CANVAS for n in coords):
            yield shape(*(n * (mm if i % 2 == 0 else -mm) for i, n in enumerate(coords)))


def _obstacles(items, left, top, width, height):
    if not isinstance(items, list):
        return
    for item in items[:256]:
        if not isinstance(item, dict):
            continue
        label, score, points = item.get("label"), item.get("score"), item.get("points")
        if type(label) is not int or not 0 <= label <= 255:
            continue
        if not isinstance(points, list) or len(points) not in (1, 2):
            continue
        if any(not isinstance(point, dict) or type(point.get(axis)) not in (int, float)
               or not 0 <= point[axis] <= CANVAS for point in points for axis in ("x", "y")):
            continue
        # Xiaomi Home marks stains at the center of the region and other objects at the first point.
        x, y = (math.floor(points[0][axis] + 0.5) for axis in ("x", "y"))
        if label in (8, 9) and len(points) == 2:
            x = (x + math.floor(points[1]["x"] + 0.5)) / 2
            y = (y + math.floor(points[1]["y"] + 0.5)) / 2
        if (x == 0 and y == 0) or not (left <= x < left + width and top <= y < top + height):
            continue
        if type(score) not in (int, float) or not 0 <= score <= 100:
            score = None
        yield dict(label=label, score=score, x=x-left, y=y-top)


def decode(blob):
    payload = json.loads(blob)
    grid = _header(payload["mapData"])
    meta = payload["mapExt"]
    if not isinstance(meta, dict):
        raise ValueError("Invalid X90 metadata")
    floor = meta["mapId"]
    if isinstance(floor, str) and floor.isascii() and floor.isdigit():
        floor = int(floor)
    if type(floor) is not int or not 0 <= floor <= 99:
        raise ValueError("Invalid X90 floor")
    if any(type(grid[key]) is not int for key in ("width", "height", "xMin", "yMax")):
        raise ValueError("Invalid X90 grid")
    width, height = grid["width"], grid["height"]
    mm = grid["resolution"] * 10
    # The X90 plugin measures Y downward. The SDK stores rows from bottom to top.
    # Use the top-left corner of the full canvas as the SDK origin.
    left = grid["yMax"]
    top = CANVAS - grid["xMin"] - height
    if (grid["totalWidth"] != CANVAS or grid["totalHeight"] != CANVAS or mm != 50
            or not 0 < width <= CANVAS or not 0 < height <= CANVAS
            or not 0 <= left <= CANVAS - width or not 0 <= top <= CANVAS - height):
        raise ValueError("Неизвестный масштаб или границы карты X90 Ultra.")
    raster = _block(grid["map"], width * height)
    if not any(raster):
        raise ValueError("Карта пока пуста.")
    # 1 marks a wall and 2 marks the floor. Room IDs already match roomInfos.id.
    pixels = raster.replace(b"\x01", b"\xff")
    labels = {}
    settings = {}
    if meta.get("saved") == 1:
        for room in payload.get("roomInfos") or []:
            if not isinstance(room, dict):
                continue
            room_id = room.get("id")
            if type(room_id) is int and 3 <= room_id <= 63 and room_id not in labels and room_id in pixels:
                prefer = room.get("prefer") or {}
                settings[room_id] = dict(category=room.get("type"), **{
                    key: prefer[key] for key in ("count", "mode", "wind", "water", "drag", "order")
                    if isinstance(prefer, dict) and type(prefer.get(key)) is int
                })
                labels[room_id] = MapSegment(room_id, str(room.get("name") or "").strip()[:80])
    obstacles = list(_obstacles(payload.get("aiInfos"), left, top, width, height))
    return MapData(
        width=width, height=height, resolution=mm, pixels=pixels,
        origin_x=left * mm, origin_y=-(top + height - 1) * mm,
        charger=_position(payload.get("chargePos"), mm),
        vacuum=_position(payload.get("robotPos"), mm, robot=True),
        path=_trace(payload.get("mapTraceData"), mm),
        segments=tuple(labels.values()),
        virtual_walls=tuple(_regions(payload.get("unSweepWalls"), mm, VirtualWall)),
        no_go_zones=tuple(_regions(payload.get("unSweepAreas"), mm, Quadrilateral)),
        no_mop_zones=tuple(_regions(payload.get("unMopAreas"), mm, Quadrilateral)),
        zones=(),
    ), floor, settings, meta.get("saved"), obstacles
