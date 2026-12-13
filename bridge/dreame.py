"""One private pipe, one Dreamehome session. Never send credentials to the WebView."""

import hashlib
import json
import re
from pathlib import Path
from threading import Lock
from time import monotonic

import dreame_map
from dreame_api import OFFLINE, Cloud, Failure

MODELS = json.loads(Path(__file__).with_name("dreame_models.json").read_text(encoding="utf-8"))
UNSUPPORTED = "Это устройство Dreamehome пока не поддерживается."
REJECTED = "Dreamehome не подтвердил команду. Проверьте состояние робота."
# Property and action IDs from Tasshack/dreame-vacuum, types.py (MIT).
FIELDS = {
    (2, 1): ("status", "0"),
    (2, 2): ("faults", "1"),
    (3, 1): ("battery", "2"),
    (4, 2): ("time", "6"),
    (4, 3): ("area", "7"),
    (4, 4): ("fan", "8"),
    (4, 23): ("mode", "27"),
    (28, 1): ("water", "191"),
    (4, 25): ("dock", "29"),
    (15, 5): ("dustState", "140"),
    (9, 2): ("brush", "120"),
    (10, 2): ("side", "122"),
    (11, 1): ("filter", "123"),
    (18, 1): ("mop", "145"),
    (20, 1): ("detergent", "150"),
}
HOURS = {
    (9, 1): ("brushHours", "119"),
    (10, 1): ("sideHours", "121"),
    (11, 2): ("filterHours", "124"),
    (18, 2): ("mopHours", "146"),
    (20, 2): ("detergentHours", "151"),
}
READS = {**FIELDS, **HOURS}
COUNTER_MAX = {
    "battery": 100,
    "dock": 7,
    "dustState": 7,
    **{name.removesuffix("Hours"): 100 for name, _ in HOURS.values()},
    **{name: 20000 for name, _ in HOURS.values()},
}
MODES = {2: 1, 1: 2, 0: 3, 3: 4}  # low bits with mop lifting
WRITES = {"fan": (4, 4), "mode": (4, 23), "water": (28, 1)}
DOCK = {"wash": "2,1", "pauseWash": "1,0", "resumeWash": "1,1", "dry": "3,1", "stopDry": "3,0"}
ACTIONS = {"start": (2, 1), "resume": (2, 1), "pause": (2, 2), "stop": (4, 2), "home": (3, 1)}
STATES = {
    1: 4,
    2: 1,
    3: 5,
    4: 15,
    5: 6,
    6: 2,
    7: 17,
    8: 12,
    9: 7,
    10: 6,
    11: 10,
    12: 16,
    13: 9,
    14: 11,
    16: 12,
    17: 6,
    18: 6,
    21: 12,
    22: 12,
    23: 8,
    24: 2,
    25: 4,
    27: 4,
    28: 6,
    29: 1,
    30: 12,
    31: 6,
    32: 12,
    33: 12,
    34: 12,
    35: 12,
    36: 12,
    38: 4,
}


def readings(rows, layout="gen5"):
    out = {}
    if not isinstance(rows, list):
        return out
    for row in rows:
        if not isinstance(row, dict) or row.get("code", 0) != 0:
            continue
        key = (row.get("siid"), row.get("piid"))
        value = row.get("value")
        if not all(type(v) is int for v in key) or key not in READS or type(value) is not int:
            continue
        name = READS[key][0]
        if layout == "l10" and key[0] == 20:
            continue
        if name == "status":
            out[name] = STATES.get(value, 0)
        elif name == "faults" and 0 <= value <= 65535:
            out[name] = [value] if value else []
        elif name in ("time", "area") and 0 <= value <= 100000:
            out[name] = value * (60 if name == "time" else 100)
        elif name == "fan" and 0 <= value <= 3:
            out[name] = value + 1
        elif name == "water" and layout == "gen5" and 1 <= value <= 32:
            out[name] = 1 if value < 6 else 3 if value > 26 else 2
        elif name == "mode" and 0 <= value <= 0x7FFFFFFF:
            if layout == "gen5" or (value & 3) != 3:
                out[name] = MODES[value & 3]
            if layout != "gen5" and 1 <= value >> 16 <= 3:
                out["water"] = value >> 16
        elif 0 <= value <= COUNTER_MAX.get(name, -1):
            out[name] = value
    return out


def unit_id(region, did):
    return "dh" + hashlib.sha256(f"{region}:{did}".encode()).hexdigest()[:16]


class Robot:
    def __init__(self, api):
        self.api = api
        self.robots = []
        self.unit = None
        self.lock = Lock()
        self.pending = {}
        self.values = {}
        self.rooms = []
        self.floor = None
        self.hours = {}
        self.next_hours = 0
        self.dirty = False
        self.last = None

    @property
    def layout(self):
        profile = MODELS.get(getattr(self.api, "model", None))
        if profile is None:
            raise Failure(UNSUPPORTED)
        return profile["layout"]

    def discover(self):
        choices = []
        for d in self.api.devices():
            model, did = d.get("model", ""), str(d.get("did") or "")
            if not model.startswith("dreame.vacuum.") or not re.fullmatch("[a-zA-Z0-9_-]{1,80}", did):
                continue
            self.robots.append((did, model))
            choices.append(
                {
                    "name": str(d.get("customName") or MODELS.get(model, {}).get("name") or model)[:80],
                    "model": model,
                    "supported": model in MODELS,
                }
            )
        return {"devices": choices}

    def changed(self, rows):
        with self.lock:
            self.pending.update(readings(rows, self.layout))

    def read(self, fields):
        layout = self.layout
        params = [
            {"did": ref, "siid": s, "piid": p}
            for (s, p), (_, ref) in fields.items()
            if not ((layout != "gen5" and s == 28) or (layout == "l10" and s == 20))
        ]
        return readings(self.api.send("get_properties", params), layout)

    def poll(self, force=False):
        if (
            force
            or self.dirty
            or self.last is None
            or monotonic() - self.last >= (60 if self.api.subscribed else 15)
        ):
            self.last = None
            with self.lock:
                self.pending.clear()
            fresh = self.read(FIELDS)
            if "status" not in fresh or "battery" not in fresh:
                raise Failure(OFFLINE)
            if (
                any(name.removesuffix("Hours") in fresh for name, _ in HOURS.values())
                and monotonic() >= self.next_hours
            ):
                self.next_hours = monotonic() + 300
                try:
                    self.hours = {k: v for k, v in self.read(HOURS).items() if k.endswith("Hours")}
                except (Failure, OSError, TypeError, ValueError, KeyError, AttributeError):
                    self.hours = {}  # optional counters must not break basic controls
            fresh.update(self.hours)
            self.values = fresh
            self.dirty = False
            self.last = monotonic()
        with self.lock:
            self.values.update(self.pending)
            self.pending.clear()
        return {
            **self.values,
            "reported": list(self.values),
            "model": self.api.model,
            "unit": self.unit,
            "provider": "dreamehome",
            "mqtt": self.api.subscribed,
            "rooms": self.rooms,
            "floor": self.floor,
            "cloud": False,
            "hasCloud": True,
        }

    def map(self):
        data, rooms, floor = dreame_map.read(self.api, self.layout)
        result = dreame_map.render(data, rooms)
        self.rooms, self.floor = rooms, floor
        return {**result, "floor": floor}

    def setting(self, op, value):
        if type(value) is not int or op not in self.values or not 1 <= value <= (3 if op == "water" else 4):
            raise Failure(UNSUPPORTED)
        packed = self.layout != "gen5"
        if packed and op == "mode" and value == 4:
            raise Failure(UNSUPPORTED)
        siid, piid = WRITES[op]
        if op == "mode" or (packed and op == "water"):
            # Other bytes store washing frequency and mop moisture. Read before modifying.
            rows = self.api.send("get_properties", [{"siid": 4, "piid": 23, "did": "27"}])
            if not isinstance(rows, list) or len(rows) != 1 or op not in readings(rows, self.layout):
                raise Failure(UNSUPPORTED)
            siid, piid = WRITES["mode"]
            raw = rows[0]["value"]
            if op == "water":
                raw = (raw & 0xFFFF) | (value << 16)
            else:
                raw = (raw & ~3) | (2, 1, 0, 3)[value - 1]
        elif op == "water":
            raw = (5, 16, 27)[value - 1]
        else:
            raw = value - 1
        self.last = None
        reply = self.api.send(
            "set_properties", [{"did": self.api.did, "siid": siid, "piid": piid, "value": raw}]
        )
        if (
            not isinstance(reply, list)
            or len(reply) != 1
            or reply[0].get("code") != 0
            or reply[0].get("siid", siid) != siid
            or reply[0].get("piid", piid) != piid
        ):
            raise Failure(REJECTED)
        # A preset may contain several consecutive settings. Keep the acknowledged
        # level for room commands and force the next poll to verify the result.
        self.values[op] = value
        self.last = monotonic()
        self.dirty = True
        return {"ok": True}

    def segments(self, ids):
        if (
            not isinstance(ids, list)
            or not ids
            or len(ids) > 61
            or any(type(i) is not int or not 1 <= i <= 61 for i in ids)
            or len(set(ids)) != len(ids)
            or not set(ids).issubset({r["id"] for r in self.rooms})
        ):
            raise Failure(dreame_map.CHANGED)
        _, rooms, floor = dreame_map.read(self.api, self.layout)
        if floor != self.floor or rooms != self.rooms:
            raise Failure(dreame_map.CHANGED)
        if "fan" not in self.values or "water" not in self.values:
            raise Failure(UNSUPPORTED)
        request = {"selects": [[i, 1, self.values["fan"] - 1, self.values["water"], 1] for i in ids]}
        return [{"piid": 1, "value": 18}, {"piid": 10, "value": json.dumps(request, separators=(",", ":"))}]

    def station(self, op):
        status, dock = self.values.get("status"), self.values.get("dock")
        required = {"pauseWash": 1, "resumeWash": 4, "stopDry": 2}
        if op in required:
            if dock != required[op]:
                raise Failure(REJECTED)
        elif status not in (2, 9) or dock not in (None, 0) or self.values.get("dustState") == 1:
            raise Failure(REJECTED)
        if op == "dust":
            return 15, 1, []
        return 4, 4, [{"piid": 10, "value": DOCK[op]}]

    def request(self, req):
        op = req.get("op")
        if not self.unit:
            index = req.get("index")
            if op != "select" or type(index) is not int or not 0 <= index < len(self.robots):
                raise Failure(UNSUPPORTED)
            did, model = self.robots[index]
            if model not in MODELS:
                raise Failure(UNSUPPORTED)
            self.api.select(did, model)
            self.unit = unit_id(self.api.region, did)
            self.robots.clear()
            self.api.subscribe(self.changed)
            return self.poll()
        if req.get("unit") != self.unit:
            raise Failure(UNSUPPORTED)
        if op in ("poll", "refresh"):
            return self.poll(op == "refresh")
        if op == "map":
            return self.map()
        if self.last is None:
            raise Failure(UNSUPPORTED)
        ids = req.get("rooms", [])
        if ids and op != "start":
            raise Failure(UNSUPPORTED)
        if op in WRITES:
            return self.setting(op, req.get("value"))
        if not isinstance(ids, list):
            raise Failure(UNSUPPORTED)
        if op == "start" and ids:
            siid, aiid, payload = 4, 1, self.segments(ids)
        elif op in DOCK or op == "dust":
            siid, aiid, payload = self.station(op)
        elif op in ACTIONS:
            siid, aiid = ACTIONS[op]
            payload = []
        else:
            raise Failure(UNSUPPORTED)
        self.last = None  # force a read even when the acknowledgement is lost
        result = self.api.send("action", {"did": self.api.did, "siid": siid, "aiid": aiid, "in": payload})
        if not isinstance(result, dict) or result.get("code") != 0:
            raise Failure(REJECTED)
        return {"ok": True}


def serve(req, http, stream, output):
    api = None
    try:
        saved = req.pop("resume", None)
        if saved is not None:
            api = Cloud.resume(http, saved)
            # A refresh token may be single-use. Persist its replacement before
            # device discovery, even when the robot is currently offline.
            api.renewed = lambda: output(_renew=api.session_record())
            api.login()
        else:
            account = req.pop("account", "").strip()
            api = Cloud(http, req.get("region"), account)
            api.login(account, req.pop("password", ""))
            del account
        robot = Robot(api)
        choices = robot.discover()
        if saved is not None:
            index = next(
                (
                    i
                    for i, (did, model) in enumerate(robot.robots)
                    if unit_id(api.region, did) == req["unit"] and model == saved["model"]
                ),
                None,
            )
            output(**robot.request({"op": "select", "index": index}))
        else:
            output(**choices)
        for line in stream:
            try:
                cmd = json.loads(line)
                result = robot.request(cmd)
                if cmd.get("op") == "select" and cmd.get("save") is True:
                    result["_renew"] = api.session_record()
                    api.renewed = lambda: output(_renew=api.session_record())
                output(**result)
            except Failure as err:
                output(error=str(err))
            except Exception:  # noqa: BLE001 - never expose raw provider errors to the WebView
                output(error=OFFLINE)
    except Failure as err:
        output(error=str(err))
    except Exception:  # noqa: BLE001 - never expose raw provider errors to the WebView
        output(error=OFFLINE)
    finally:
        if api:
            api.close()
