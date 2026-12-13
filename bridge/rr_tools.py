"""Small, explicitly scoped Roborock operations shared by the protocol adapters."""

import asyncio
from time import time

from roborock import exceptions

UNSUPPORTED = "Эта функция Roborock недоступна для выбранного робота."
NO_MAP = "Обновите карту Roborock и выберите комнаты заново."
OFFLINE = "Нет ответа от Roborock. Проверьте подключение."
EXPIRED = "Сеанс Roborock истёк. Подключитесь заново."
HISTORY_LIMIT = 20


class Refused(Exception):
    """Only fixed, local error strings are allowed across the bridge."""


def history(rows, skipped=0):
    # The WebView only needs counters, never record IDs, map URLs or account data.
    now = int(time())
    records = {}
    for start, seconds, area in rows:
        if (
            all(type(v) is int for v in (start, seconds, area))
            and 946684800 <= start <= now
            and 0 < seconds <= 86400
            and 0 < area <= 1000000
            and start + seconds <= now + 90
        ):
            records[start] = {"id": start * 1000, "time": seconds, "area": area}
        else:
            skipped += 1
    return {"runs": sorted(records.values(), key=lambda r: -r["id"])[:HISTORY_LIMIT], "skipped": skipped}


async def v1_history(summary):
    await summary.refresh()
    rows = []
    skipped = 0
    identifiers = sorted({r for r in summary.records or [] if type(r) is int and r > 0}, reverse=True)
    deadline = asyncio.get_running_loop().time() + 23
    for key in identifiers[:HISTORY_LIMIT]:
        if asyncio.get_running_loop().time() >= deadline:
            skipped += min(len(identifiers), HISTORY_LIMIT) - len(rows) - skipped
            break
        try:
            async with asyncio.timeout(4):
                record = summary.last_clean_record if key == identifiers[0] else None
                if record is None or record.begin != key:
                    record = await summary.get_clean_record(key)
            if (
                record.complete != 1
                or record.error
                or record.clean_type in (4, 5, 6)
                or type(record.area) is not int
            ):
                skipped += 1
                continue
            rows.append((record.begin, record.duration, round(record.area / 10000)))
        except (exceptions.RoborockRateLimit, exceptions.RoborockTooManyRequest):
            raise
        except (exceptions.RoborockException, TimeoutError, ValueError, TypeError, OSError):
            skipped += 1
    return history(rows, skipped)


def option(key, value, choices):
    if type(value) is not int or value not in choices:
        return None
    return {"key": key, "value": value, "choices": list(choices)}


# Never expose a free-form RPC, method or enum name to the UI.
V1_SETTINGS = {
    "empty": ("dust_collection", "status", "frequency_options", "set_frequency"),
    "power": ("dust_collection_mode", "mode", "dust_collection_mode_options", "set_dust_collection_mode"),
    "wash": ("wash_towel_mode", "wash_mode", "wash_towel_mode_options", "set_wash_towel_mode"),
    "dry": ("mop_dryer", "status", None, None),
}


def code(value):
    return getattr(value, "code", getattr(value, "value", value))


async def v1_dock(api, change=None):
    rows = []
    for key, (name, attr, options, setter) in V1_SETTINGS.items():
        trait = getattr(api, name, None)
        if trait is None or (change is not None and key != change.get("key")):
            continue
        try:
            async with asyncio.timeout(4):
                await trait.refresh()
            available = {code(v): v for v in getattr(trait, options)} if options else {0: False, 1: True}
            setting = option(key, code(getattr(trait, attr)), available)
        except (exceptions.RoborockException, TimeoutError, ValueError, TypeError, OSError):
            if change is not None:
                raise
            continue
        if not setting:
            continue
        if change is not None:
            value = change.get("value")
            if type(value) is not int or value not in available:
                raise Refused(UNSUPPORTED)
            if value != setting["value"]:
                if setter:
                    await getattr(trait, setter)(available[value])
                elif value:
                    await trait.enable()
                else:
                    await trait.disable()
            await trait.refresh()
            if code(getattr(trait, attr)) != value:
                raise Refused(OFFLINE)
            return {"ok": True}
        rows.append(setting)
    if change is not None:
        raise Refused(UNSUPPORTED)
    return {"settings": rows}
