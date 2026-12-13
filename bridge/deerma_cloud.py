"""Чтение архива и версий X90 через активный сеанс Xiaomi Home."""
import base64
import hashlib
import json
import re
import zlib


def _call(connector, req, endpoint, payload):
    url = connector._api_url(req["region"]) + endpoint
    reply = connector._encrypted_call(url, {"data": json.dumps(payload)})
    if reply and reply.get("code") == 0:
        return reply.get("result")
    return None


def _version(version):
    if isinstance(version, dict):
        version = version.get("version")
    if isinstance(version, str) and re.fullmatch(r"[0-9]+(?:[._-][0-9]+){1,6}", version):
        return version
    return None


def firmware(connector, req):
    result = _call(connector, req, "/home/checkversion", {"did": req["did"], "pid": 0})
    if isinstance(result, dict):
        current = _version(result.get("curr")) or _version(result.get("curVersion"))
        latest = _version(result.get("latest")) or _version(result.get("newVersion"))
        available = result.get("hasNewFirmware")
        if type(available) is not bool:
            available = None
            if type(result.get("isLatest")) is bool:
                available = not result["isLatest"]
        if latest or available is not None:
            return dict(current=current, latest=latest, available=available)
    # Каталог модели не подтверждает выдачу обновления конкретному устройству.
    catalog = _call(connector, req, "/home/latest_version", {"model": req["model"]})
    latest = _version(catalog)
    if latest:
        return dict(catalog=latest)
    return dict(error="Xiaomi Home не вернул сведения о прошивке.")


def records(connector, req):
    prop = dict(did=req["did"], siid=4, piid=11)
    result = _call(connector, req, "/miotspec/prop/get", {"params": [prop]})
    if not isinstance(result, list) or len(result) != 1:
        raise ValueError("history")
    item = result[0]
    if item.get("code") != 0 or any(item.get(k) != v for k, v in prop.items()):
        raise ValueError("history")
    encoded = item["value"]
    if encoded == "":
        return []
    if not isinstance(encoded, str) or len(encoded) > 512 * 1024:
        raise ValueError("size")
    stream = zlib.decompressobj(zlib.MAX_WBITS + 32)
    raw = stream.decompress(base64.b64decode(encoded), 512 * 1024)
    if not stream.eof:
        raise ValueError("size")
    rows = json.loads(raw)
    if not isinstance(rows, list):
        raise ValueError("history")
    entries = []
    for row in reversed(rows):
        if not isinstance(row, dict):
            continue
        date, time = str(row.get("d", "")), str(row.get("t", ""))
        if not re.fullmatch(r"[0-9./-]{4,10}", date) or not re.fullmatch(r"[0-9:]{4,8}", time):
            continue
        summary = dict(date=date, time=time)
        for key, name in (("T", "seconds"), ("A", "area"), ("M", "mode"), ("c", "result")):
            number = row.get(key)
            if type(number) in (int, float) and 0 <= number <= 10000000:
                summary[name] = number
        obj = row.get("U")
        # Имя объекта остаётся в мосте. При открытии повторно сверяем запись с архивом.
        if isinstance(obj, str) and 0 < len(obj) <= 2048:
            summary["key"] = hashlib.sha256(json.dumps([date, time, obj]).encode()).hexdigest()
        entries.append((summary, obj))
    return entries


def floors(blob):
    infos = json.loads(blob)
    if not isinstance(infos, list):
        raise ValueError("floors")
    result = {}
    for info in infos:
        meta = info["mapExt"]
        floor = meta["mapId"]
        if isinstance(floor, str) and floor.isascii() and floor.isdigit():
            floor = int(floor)
        if type(floor) is int and 0 <= floor <= 99:
            name = meta.get("name")
            result[floor] = dict(id=floor, name=name[:64] if isinstance(name, str) else "")
    return list(result.values())


def map_url(connector, req, obj):
    endpoint = "getfileurl_v3" if req["request"] == "record" else "get_interim_file_url_pro"
    result = _call(connector, req, "/v2/home/" + endpoint, dict(did=req["did"], obj_name=obj))
    if isinstance(result, dict) and result.get("url"):
        return result["url"]
    return connector.get_map_url(req["region"], obj)
