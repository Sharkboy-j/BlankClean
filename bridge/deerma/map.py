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


def _markings(payload, left, top, width, height):
    layers = {"editable": []}
    for key, field, sizes in (
        ("walls", "unSweepWalls", (4,)),
        ("restricted", "unSweepAreas", (8,)),
        ("dry", "unMopAreas", (8,)),
        ("carpets", "carpets", (8,)),
        ("thresholds", "thresholds", (4, 8)),
    ):
        text = payload.get(field)
        items = layers[key] = []
        if not isinstance(text, str) or len(text) > 8192:
            continue
        complete = True
        for group in filter(None, text.split(";")):
            fields = group.split(",")
            prefer = None
            try:
                if key == "carpets" and len(fields) == 9:
                    prefer = [int(n) for n in fields.pop().split("_")]
                    if (len(prefer) != 4 or prefer[0] not in range(4)
                            or any(n not in (0, 1) for n in prefer[1:])):
                        complete = False
                        prefer = None
                coords = [int(n) for n in fields]
            except ValueError:
                complete = False
                continue
            if len(coords) not in sizes or any(not 0 <= n < CANVAS for n in coords):
                complete = False
                continue
            points = [[x - left, y - top] for x, y in zip(coords[::2], coords[1::2])]
            if any(not (0 <= x < width and 0 <= y < height) for x, y in points):
                complete = False
            items.append(dict(points=points, prefer=prefer) if key == "carpets" else points)
        # Робот заменяет весь слой, поэтому неполный список доступен только для просмотра.
        if complete and len(items) <= (20 if key == "carpets" else 10):
            layers["editable"].append(key)
    return layers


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
                neighbors = room.get("neibs")
                if isinstance(neighbors, str):
                    neighbors = neighbors.split(",")
                if isinstance(neighbors, list):
                    settings[room_id]["neighbors"] = sorted({
                        int(n) for n in neighbors[:64] if str(n).isascii() and str(n).isdigit()
                        and len(str(n)) <= 2 and 3 <= int(n) <= 63 and int(n) != room_id
                    })
                labels[room_id] = MapSegment(room_id, str(room.get("name") or "").strip()[:80])
    obstacles = list(_obstacles(payload.get("aiInfos"), left, top, width, height))
    layers = _markings(payload, left, top, width, height)

    def regions(key, shape):
        return tuple(shape(*(v for x, y in points for v in ((left + x) * mm, -(top + y) * mm)))
                     for points in layers[key])

    return MapData(
        width=width, height=height, resolution=mm, pixels=pixels,
        origin_x=left * mm, origin_y=-(top + height - 1) * mm,
        charger=_position(payload.get("chargePos"), mm),
        vacuum=_position(payload.get("robotPos"), mm, robot=True),
        path=_trace(payload.get("mapTraceData"), mm),
        segments=tuple(labels.values()),
        virtual_walls=regions("walls", VirtualWall),
        no_go_zones=regions("restricted", Quadrilateral),
        no_mop_zones=regions("dry", Quadrilateral),
        zones=(),
    ), floor, settings, meta.get("saved"), obstacles, layers
