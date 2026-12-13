"""Подписка X90 на события MIoT через отдельный доступ Xiaomi OAuth."""
import json
import os
import secrets
import sys
import threading
import time
from pathlib import Path


class Events:
    def __init__(self, did, maps):
        self.prefix = f"device/{did}/up/"
        self.topics = [self.prefix + topic for topic in (
            "properties_changed/#", "event_occured/4/3", "event_occured/7/1",
        )]
        if maps:
            self.topics.append(self.prefix + "event_occured/4/1")
        self.state = "connecting"
        self.changes = {}
        self.results = []
        self.lock = threading.Lock()

    def receive(self, topic, payload):
        if len(payload) > 65536 or not topic.startswith(self.prefix):
            return
        try:
            params = json.loads(payload)["params"]
            address = topic[len(self.prefix):]
            service = params["siid"]
            if address.startswith("properties_changed/"):
                if address == f"properties_changed/{service}/{params['piid']}" and service in (2, 3, 4, 6):
                    self.changes["status"] = True
                return
            if topic not in self.topics or address != f"event_occured/{service}/{params['eiid']}":
                return
            if service == 4 and params["eiid"] == 1:
                # Имя объекта не покидает мост. Контроллер сам запрашивает текущий кадр.
                self.changes["map"] = True
                return
            for arg in params["arguments"]:
                code = arg["value"]
                if service == 7 and arg["piid"] == 2 and type(code) is int and 1 <= code <= 42:
                    self.results = [dict(code=code, timestamp=int(time.time()))] + self.results[:7]
                if service == 4 and type(code) is int:
                    self.changes.update(status=True, message=code)
        except (KeyError, TypeError, ValueError, UnicodeError):
            return


def serve(req, output):
    path = Path(os.environ.get("BC_XIAOMI_EVENTS") or Path.home() / ".config/blankclean/xiaomi-events.json")
    if not path.is_file():
        return output(state="off")
    import paho.mqtt.client as mqtt
    import certifi

    with path.open(encoding="utf-8") as file:
        config = json.load(file)
    did, region = req["did"], req["region"]
    if str(config["did"]) != did or config["region"] != region or not did.isdecimal():
        return output(state="off")
    events = Events(did, req["maps"])
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="ha." + secrets.token_hex(16),
                         protocol=mqtt.MQTTv5)
    client.username_pw_set(str(config["app_id"]), config["access_token"])
    client.tls_set(ca_certs=certifi.where())

    def connected(client, userdata, flags, reason, properties):
        with events.lock:
            events.state = "failed" if reason.is_failure else "connecting"
        if not reason.is_failure:
            client.subscribe([(topic, 1) for topic in events.topics])

    def subscribed(client, userdata, mid, reasons, properties):
        with events.lock:
            events.state = "failed" if any(item.is_failure for item in reasons) else "online"

    def disconnected(client, userdata, flags, reason, properties):
        with events.lock:
            events.state = "failed"

    def receive(client, userdata, message):
        if not message.retain and not message.dup:
            with events.lock:
                events.receive(message.topic, message.payload)

    client.on_connect, client.on_subscribe = connected, subscribed
    client.on_disconnect, client.on_message = disconnected, receive
    client.connect_async(f"{region}-ha.mqtt.io.mi.com", port=8883, keepalive=60)
    client.loop_start()
    started = time.monotonic()
    try:
        for line in sys.stdin:
            with events.lock:
                if events.state == "connecting" and time.monotonic() - started > 15:
                    events.state = "failed"
                if line.strip() == "bit":
                    output(state=events.state, events=events.results)
                else:
                    output(state=events.state, **events.changes)
                    events.changes.clear()
                if events.state == "failed":
                    break
    finally:
        client.disconnect()
        client.loop_stop()
