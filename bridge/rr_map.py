"""Convert the V1 map to the same grid used by BlankClean's 3D viewer."""

import base64
import struct


def grid(raw, width, height):
    # The rendered PNG contains overlays. Use the image block for exact segment ids.
    if not raw or len(raw) > 16 * 1024 * 1024 or len(raw) < 20:
        raise ValueError
    start = struct.unpack_from("<H", raw, 2)[0]
    if start < 20 or not (0 < width <= 2048 and 0 < height <= 2048):
        raise ValueError
    while start + 8 <= len(raw):
        kind, head, size = struct.unpack_from("<HHI", raw, start)
        end = start + head + size
        if head < 8 or end > len(raw):
            raise ValueError
        if kind == 2:
            if head < 24 or size != width * height:
                raise ValueError
            return raw[start + head : end]
        start = end
    raise ValueError


def scene(content):
    m = content.map_data
    dim = m.image.dimensions
    w, h = dim.width, dim.height
    cells = grid(content.raw_api_response, w, h)
    removed = m.additional_parameters.get("removed_map")
    if removed:
        cells = bytearray(cells)
        for index in removed:
            if 0 <= index < len(cells):
                cells[index] = 0
    blocks, previous, segments = [], {}, set()
    for y in range(h):
        row = (h - y - 1) * w
        current = {}
        x = 0
        while x < w:
            pixel = cells[row + x]
            end = x + 1
            while end < w and cells[row + end] == pixel:
                end += 1
            if pixel:
                room = 0 if pixel in (7, 255) else pixel >> 3 if pixel & 7 == 7 else -1
                if room > 0:
                    segments.add(room)
                key = (x, end, room)
                if key in previous:
                    block = previous[key]
                    block[3] += 1
                else:
                    block = [x, y, end - x, 1, room]
                    blocks.append(block)
                    if len(blocks) > 100000:
                        raise ValueError
                current[key] = block
            x = end
        previous = current

    def xy(x, y):
        return [round(x / 50 - dim.left, 2), round(h - 1 + dim.top - y / 50, 2)]

    def at(p):
        return xy(p.x, p.y) + [getattr(p, "a", None) or 0] if p else None

    def areas(items):
        return [[xy(getattr(a, f"x{i}"), getattr(a, f"y{i}")) for i in range(4)] for a in items or []]

    path = [
        xy(p.x, p.y) + [int(i == 0)] for part in (m.path.path if m.path else []) for i, p in enumerate(part)
    ]
    left, top = dim.left * 50, dim.top * 50
    result = {
        "width": w,
        "height": h,
        "mm": 50,
        "blocks": blocks,
        "path": path[-24000:],
        "bot": at(m.vacuum_position),
        "dock": at(m.charger),
        "bounds": [left, top, left + (w - 1) * 50, top + (h - 1) * 50],
        "walls": [[xy(a.x0, a.y0), xy(a.x1, a.y1)] for a in m.walls or []],
        "restricted": areas(m.no_go_areas),
        "dry": areas(m.no_mopping_areas),
        "zones": [],
    }
    if not blocks or not content.image_content or not content.image_content.startswith(b"\x89PNG"):
        raise ValueError
    return {"png": base64.b64encode(content.image_content).decode("ascii"), "scene": result}, segments


def restrictions(scene):
    """Recover V1 millimetres from map coordinates, without touching the displayed PNG."""
    left, _, _, top = scene["bounds"]

    def points(line):
        return [v for x, y in line for v in (round(left + 50 * x), round(top - 50 * y))]

    return [[0, *points(p)] for p in scene["restricted"]] + [[1, *points(p)] for p in scene["walls"]]


def revision(content, floor, view):
    """Bind edits to the floor, image origin, room grid and all existing barriers."""
    import hashlib
    import json

    m = content.map_data
    # save_map replaces the list. Never rewrite a list with unsupported zone types.
    if (
        type(floor) is not int
        or floor < 0
        or view["dry"]
        or getattr(m, "no_carpet_areas", None)
        or len(view["walls"]) + len(view["restricted"]) >= 10
    ):
        return None
    raw = content.raw_api_response
    cursor = struct.unpack_from("<H", raw, 2)[0]
    found = set()
    while cursor < len(raw):
        if cursor + 8 > len(raw):
            return None
        kind, head, size = struct.unpack_from("<HHI", raw, cursor)
        if head < 8 or kind not in {*range(1, 20), 1024} or cursor + head + size > len(raw):
            return None
        if kind in (9, 10, 12, 19):
            if kind in found or head < 10:
                return None
            found.add(kind)
            count = struct.unpack_from("<H", raw, cursor + 8)[0]
            if (
                (kind in (12, 19) and count)
                or size != count * (8 if kind == 10 else 16)
                or (kind in (9, 10) and count != len(view["walls" if kind == 10 else "restricted"]))
            ):
                return None
        cursor += head + size
    items = restrictions(view)
    if any(v < 0 or v > 65535 for item in items for v in item[1:]):
        return None
    payload = [floor, view["bounds"], view["blocks"], items]
    return hashlib.sha256(json.dumps(payload, separators=(",", ":")).encode()).hexdigest()[:24]


def barrier(view, kind, coords):
    if (
        kind not in ("zone", "wall")
        or not isinstance(coords, list)
        or len(coords) != 4
        or any(
            type(v) is not int or not 0 <= v < view["width" if i % 2 == 0 else "height"]
            for i, v in enumerate(coords)
        )
    ):
        raise ValueError
    x, y, x2, y2 = coords
    if kind == "zone":
        x, x2 = sorted((x, x2))
        y, y2 = sorted((y, y2))
        if min(x2 - x, y2 - y) < 4:
            raise ValueError
    elif (x - x2) ** 2 + (y - y2) ** 2 < 16:
        raise ValueError
    for p in (view["dock"], view["bot"]):
        if p:
            a, b = p[:2]
            if kind == "zone" and x - 4 <= a <= x2 + 4 and y - 4 <= b <= y2 + 4:
                raise ValueError
            if kind == "wall":
                dx, dy = x2 - x, y2 - y
                t = min(1, max(0, ((a - x) * dx + (b - y) * dy) / (dx * dx + dy * dy)))
                if (a - x - t * dx) ** 2 + (b - y - t * dy) ** 2 <= 16:
                    raise ValueError
    left, _, _, top = view["bounds"]
    x, x2, y, y2 = left + 50 * x, left + 50 * x2, top - 50 * y, top - 50 * y2
    if min(x, x2, y, y2) < 0 or max(x, x2, y, y2) > 65535:
        raise ValueError
    return [1, x, y, x2, y2] if kind == "wall" else [0, x, y2, x2, y2, x2, y, x, y]


def shape_key(item):
    return item[0], tuple(sorted(zip(item[1::2], item[2::2])))
