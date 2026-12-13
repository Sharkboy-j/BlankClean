"""Smart Life / Tuya Smart. User-approved QR sharing, no account password."""

import base64
import io
import re
from urllib.parse import urlsplit

import certifi
import qrcode
import requests
from tuya_device_handlers.definition.vacuum import get_default_definition
from tuya_device_handlers.helpers.homeassistant import TuyaVacuumAction as Action
from tuya_sharing.manager import Manager
from tuya_sharing.user import LoginControl
from partners import Entry, Failure, Partner, mark

# Public client and QR schema for Tuya's Home Assistant device-sharing channel.
# This grant is identified as Home Assistant on the confirmation screen.
CLIENT = "HA_3y9q4ak7g4ephrvke"
SCHEMA = "haauthorize"
ACTIONS = {"start": Action.START, "stop": Action.STOP, "home": Action.RETURN_TO_BASE, "pause": Action.PAUSE}
STATES = {"cleaning": 4, "paused": 5, "returning": 6, "docked": 2, "idle": 1, "error": 15}
TOKEN_FIELDS = ("t", "uid", "expire_time", "access_token", "refresh_token")


class Session(requests.Session):
    def __init__(self):
        super().__init__()
        self.trust_env = False

    def request(self, method, url, **kwargs):
        mark()
        kwargs.update(allow_redirects=False, verify=certifi.where(), timeout=(5, 10))
        result = super().request(method, url, **kwargs)
        if result.status_code != 200:
            raise Failure("unreachable")
        return result


def endpoint(value):
    parsed = urlsplit(value)
    if (
        parsed.scheme != "https"
        or parsed.path not in ("", "/")
        or parsed.query
        or parsed.fragment
        or not re.fullmatch(
            r"[a-z0-9.-]+\.(?:iotbing\.com|tuya(?:eu|us|cn|in)?\.com|tuyacn\.com|tuya(?:eu|us|in)?\.com\.cn)",
            parsed.netloc,
        )
    ):
        raise Failure("endpoint")
    return value.rstrip("/")


class Tuya(Partner):
    session = None

    async def discover(self, req, auth, verify):
        self.session = Session()
        if not auth:
            user = req.pop("account", "").strip()
            if not re.fullmatch(r"[a-zA-Z0-9_-]{4,64}", user) or req.get("password"):
                raise Failure("userCode")
            api = LoginControl()
            api.session.close()
            api.session = self.session
            ticket = api.qr_code(CLIENT, SCHEMA, user)
            if not ticket or not ticket.get("success"):
                raise Failure("userCode")
            token = ticket["result"]["qrcode"]
            if not re.fullmatch(r"[-a-zA-Z0-9_.=]{1,512}", token):
                raise Failure("userCode")
            buf = io.BytesIO()
            qrcode.make("tuyaSmart--qrLogin?token=" + token, box_size=6, border=4).save(buf, format="PNG")
            await verify(qr=base64.b64encode(buf.getvalue()).decode("ascii"))
            ok, data = api.login_result(token, CLIENT, user)
            if not ok:
                raise Failure("approval")
            auth = {
                "code": user,
                "endpoint": endpoint(data["endpoint"]),
                "terminal": data["terminal_id"],
                "token": {k: data[k] for k in TOKEN_FIELDS},
            }
        self.credentials = auth
        self.manager = Manager(
            CLIENT, auth["code"], auth["terminal"], endpoint(auth["endpoint"]), auth["token"], self
        )
        self.manager.customer_api.session.close()
        self.manager.customer_api.session = self.session
        rows = []
        # Avoid fetching specifications and local keys for unrelated categories.
        for home in self.manager.home_repository.query_homes():
            response = self.manager.customer_api.get("/v1.0/m/life/ha/home/devices", {"homeId": home.id})
            for raw in response["result"]:
                if raw.get("category") != "sd" or not re.fullmatch("[a-zA-Z0-9_-]{1,80}", raw.get("id", "")):
                    continue
                product = raw.get("product_id") or raw.get("productId") or "sd"
                if not re.fullmatch("[a-zA-Z0-9_-]{1,48}", product):
                    continue
                rows.append(Entry(raw["id"], product, str(raw.get("name") or "Tuya")[:76], raw["id"]))
        return rows

    def update_token(self, token_info):
        self.credentials["token"] = {k: token_info[k] for k in TOKEN_FIELDS}
        self.renewed = True

    def record(self):
        return self.credentials

    async def select(self, device):
        self.did = device
        devices = self.manager.device_repository.query_devices_by_ids([device])
        self.device = next(d for d in devices if d.id == device and d.category == "sd")
        self.manager.device_map[device] = self.device
        definition = get_default_definition(self.device)
        self.actions = definition.action_wrapper
        self.activity = definition.activity_wrapper
        self.commands = [k for k, v in ACTIONS.items() if self.actions and v in self.actions.options]
        if "pause" in self.commands and "pause" in self.device.function:
            self.commands.append("resume")
        if not self.commands or not self.activity:
            raise Failure("unsupported")

    async def status(self, fresh):
        result = self.manager.customer_api.get("/v1.0/m/life/ha/devices/detail", {"devIds": self.did})
        item = next(
            (d for d in result["result"] if d.get("id") == self.did and d.get("category") == "sd"), None
        )
        if not item or item.get("online") is False:
            raise Failure("unreachable")
        values = {row["code"]: row["value"] for row in item["status"]}
        self.device.status = values
        state = self.activity.read_device_status(self.device)
        status = 5 if values.get("pause") is True else STATES.get(state, 0)
        return {"status": status, "battery": values.get("electricity", values.get("battery_percentage"))}

    async def command(self, op):
        commands = (
            [{"code": "pause", "value": False}]
            if op == "resume"
            else self.actions.get_update_commands(self.device, ACTIONS[op])
        )
        if not commands or any(c["code"] not in self.device.function for c in commands):
            raise Failure("unsupported")
        resp = self.manager.customer_api.post(
            f"/v1.1/m/thing/{self.did}/commands", None, {"commands": commands}
        )
        if not resp or not resp.get("success") or resp.get("result") is False:
            raise Failure("unreachable")

    async def close(self):
        if self.session:
            self.session.close()
