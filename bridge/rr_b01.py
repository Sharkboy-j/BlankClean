"""B01 vacuums. Q7 RPC and Q10 push APIs have different commands and counters."""

import asyncio
from time import monotonic

from roborock.data import CleanRecordList
from roborock.data.b01_q7.b01_q7_code_mappings import SCWindMapping, WaterLevelMapping
from roborock.data.b01_q10.b01_q10_code_mappings import YXFanLevel, YXWaterLevel
from roborock.roborock_message import RoborockB01Props as Prop
from roborock.roborock_typing import RoborockB01Q7Methods
from rr_tools import EXPIRED, OFFLINE, UNSUPPORTED, Refused, code, history, option

Q7_STATES = {0: 1, 1: 1, 2: 5, 3: 6, 4: 2, 5: 4, 6: 16, 7: 17, 8: 11, 9: 7, 10: 12, 11: 5}
Q10_STATES = {
    2: 1,
    3: 1,
    5: 4,
    6: 6,
    7: 8,
    8: 2,
    10: 5,
    12: 15,
    14: 11,
    22: 12,
    29: 10,
    99: 10,
    102: 4,
    103: 17,
    104: 16,
    108: 3,
}
Q7_PROPS = [
    Prop.STATUS,
    Prop.QUANTITY,
    Prop.FAULT,
    Prop.WIND,
    Prop.WATER,
    Prop.CLEANING_TIME,
    Prop.CLEANING_AREA,
    Prop.MAIN_BRUSH,
    Prop.SIDE_BRUSH,
    Prop.HYPA,
    Prop.DUST_AUTO_STATE,
    Prop.DUST_FREQUENCY,
]
BASIC = {"start": "start_clean", "pause": "pause_clean", "stop": "stop_clean", "home": "return_to_dock"}


async def pushed(trait, request):
    """Subscribe before requesting. Q10 may deliver the response before the send returns."""
    event = asyncio.Event()
    unsubscribe = trait.add_update_listener(event.set)
    try:
        await request()
        await asyncio.wait_for(event.wait(), timeout=10)
    finally:
        unsubscribe()


class B01Robot:
    def __init__(self, device, unit, family):
        self.device, self.unit, self.family = device, unit, family
        self.q7 = family == "Q7"
        self.api = getattr(device, "b01_q7_properties" if self.q7 else "b01_q10_properties", None)
        if not self.api:
            raise Refused(UNSUPPORTED)
        self.controls = self.api if self.q7 else self.api.vacuum
        self.commands = dict(
            BASIC,
            **({"locate": "find_me", "resume": "start_clean"} if self.q7 else {"resume": "resume_clean"}),
        )
        self.last = self.status = None
        self.writes = {}

    def dock(self):
        if self.q7:
            state, frequency = self.status.dust_auto_state, self.status.dust_frequency
            return [r for r in [option("auto", state, [0, 1]), option("interval", frequency, [1, 2, 3])] if r]
        switch = self.api.dust_collection.dust_switch
        return [option("auto", int(switch), [0, 1])] if switch is not None else []

    async def read(self, force=False):
        if not self.device.is_connected:
            raise Refused(OFFLINE)
        if force or self.last is None or monotonic() - self.last >= 30:
            self.last = None
            if self.q7:
                self.status = await self.api.query_values(Q7_PROPS)
            else:
                # Q10 notifies only on changes. An unchanged, already populated
                # status will never trigger an update listener.
                if self.api.status.status is None or self.api.status.battery is None:
                    await pushed(self.api.status, self.api.refresh)
                else:
                    await self.api.refresh()
                self.status = self.api.status
            self.last = monotonic()
        s = self.status
        if not s or s.status is None or type(s.battery) is not int or not 0 <= s.battery <= 100:
            raise Refused(OFFLINE)
        state = (Q7_STATES if self.q7 else Q10_STATES).get(code(s.status), 0)
        error = code(s.fault) or 0
        result = {
            "provider": "roborock",
            "unit": self.unit,
            "protocol": "B01",
            "family": self.family,
            "model": self.device.product.model,
            "product": str(self.device.product.name or "")[:72],
            "fw": self.device.device_info.fv,
            "local": False,
            "hasCloud": False,
            "cloud": False,
            "rooms": [],
            "floor": None,
            "status": state,
            "battery": s.battery,
            "faults": [error] if error > 0 else [],
            "station": [],
            "dockSettings": bool(self.dock()),
            "commands": list(self.commands),
            "writes": {},
        }
        if self.q7:
            result.update(time=s.cleaning_time, area=s.cleaning_area)
            for k, attr, total in [
                ("brush", "main_brush", 18000),
                ("side", "side_brush", 12000),
                ("filter", "filter", 9000),
            ]:
                left = getattr(s, attr + "_time_left")
                if left is not None and 0 <= left <= total:
                    result[k], result[k + "Hours"] = round(100 * left / total), left // 60
        else:
            result.update(
                time=s.clean_time * 60 if s.clean_time is not None else None,
                area=s.clean_area * 100 if s.clean_area is not None else None,
            )
        for key, level, limit in [
            ("fan", s.wind if self.q7 else s.fan_level, 4),
            ("water", s.water if self.q7 else s.water_level, 3),
        ]:
            if code(level) in range(1, limit + 1):
                result[key] = code(level)
                result["writes"][key] = list(range(1, limit + 1))
        self.writes = result["writes"]
        return result

    async def history(self):
        if self.q7:
            reply = await self.api.send(command=RoborockB01Q7Methods.GET_RECORD_LIST, params={})
            if not isinstance(reply, dict):
                raise Refused(OFFLINE)
            items = CleanRecordList.from_dict(reply).record_list
            details = [item.detail_parsed for item in items[:50]]
            rows = [
                (r.record_start_time, r.record_use_time, r.record_clean_area)
                for r in details
                if r and not r.record_faultcode and r.record_task_status == 20
            ]
        else:
            trait = self.api.clean_history
            await pushed(trait, trait.refresh)
            details = trait.records[:50]
            rows = [
                (r.start_time, r.clean_time * 60, r.clean_area * 100)
                for r in details
                if code(r.cleaning_result) == 1 and r.clean_time and r.clean_area
            ]
        return history(rows, len(details) - len(rows))

    async def request(self, req):
        if req.get("unit") != self.unit:
            raise Refused(EXPIRED)
        op, value = req.get("op"), req.get("value", 0)
        if req.get("rooms", []) != [] or type(value) is not int or (value and op not in ("fan", "water")):
            raise Refused(UNSUPPORTED)
        if op in ("poll", "refresh"):
            return await self.read(op == "refresh")
        if op == "rrHistory":
            return await self.history()
        if op in ("rrDock", "rrSetDock"):
            await self.read(True)
            if op == "rrDock":
                return {"settings": self.dock()}
            change = req.get("args", {})
            key, new = change.get("key"), change.get("value")
            if (
                (Q7_STATES if self.q7 else Q10_STATES).get(code(self.status.status)) not in (1, 2)
                or type(new) is not int
                or not any(r["key"] == key and new in r["choices"] for r in self.dock())
            ):
                raise Refused(UNSUPPORTED)
            if key == "interval":
                await self.api.set_dust_collection_frequency(new)
            elif self.q7:
                await self.api.set_dust_collection(bool(new))
            else:
                switch = self.api.dust_collection
                if switch.dust_switch != bool(new):
                    await pushed(switch, switch.enable if new else switch.disable)
            await self.read(True)
            if not any(r["key"] == key and new == r["value"] for r in self.dock()):
                raise Refused(OFFLINE)
        elif op in self.commands:
            await getattr(self.controls, self.commands[op])()
        elif op in ("water", "fan") and value in self.writes.get(op, []):
            if op == "water":
                await self.controls.set_water_level(
                    (WaterLevelMapping if self.q7 else YXWaterLevel).from_code(value)
                )
            elif self.q7:
                await self.controls.set_fan_speed(SCWindMapping.from_code(value))
            else:
                await self.controls.set_fan_level(YXFanLevel.from_code(value))
        else:
            raise Refused(UNSUPPORTED)
        self.last = None
        return {"ok": True}
