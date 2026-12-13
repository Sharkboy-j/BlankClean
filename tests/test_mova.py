"""Offline MOVAhome account, command, map and isolation tests."""
import io
import json
import unittest
from unittest.mock import Mock, patch

import dreame
import dreame_map
from dreame_api import Cloud, Failure, S
from test_dreame import AUTH, DID, ROWS, current, frame, ok, response

MODEL = "mova.vacuum.r2475a"
INFO = {"did": DID, "model": MODEL, "masterUid": "owner", "bindDomain": "node.eu.iot.mova-tech.com:8883"}


class Mova(unittest.TestCase):
    def setUp(self):
        self.http = Mock()
        self.api = Cloud(self.http, "eu", "fake", mova=True)
        self.unit = dreame.unit_id("eu", DID, True)
        client = patch("dreame_api.mqtt.Client")
        self.mqtt = client.start().return_value
        self.addCleanup(client.stop)

    def serve(self, req, commands=()):
        replies = []
        stream = io.StringIO("".join(json.dumps(cmd) + "\n" for cmd in commands))
        dreame.serve(dict(req, op="mova"), self.http, stream, lambda **r: replies.append(r))
        return replies

    def test_select_control_and_restore(self):
        devices = [INFO, dict(INFO, model="mova.vacuum.r2475b"), dict(INFO, model="dreame.vacuum.r502ka")]
        start = [AUTH, ok({"page": {"records": devices}}), ok(INFO), ok({"result": ROWS})]
        self.http.post.side_effect = [response(data) for data in start + [ok({"result": {"code": 0}})] + start]
        choices, state, ack = self.serve(
            {"region": "eu", "account": "fake", "password": "pass-test"},
            [{"op": "select", "index": 0, "save": True}, {"op": "home", "unit": self.unit}],
        )
        self.assertEqual([x["supported"] for x in choices["devices"]], [True, False, False])
        self.assertEqual((state["unit"], state["provider"], state["battery"]), (self.unit, "movahome", 62))
        self.assertEqual(ack, {"ok": True})
        record = state.pop("_renew")
        self.assertEqual(set(record), {"region", "provider", "refresh", "tag"})
        self.assertFalse(any(s in json.dumps([choices, state]) for s in ("pass-test", "renew", DID)))
        renewal, restored = self.serve({"resume": dict(record, model=MODEL), "unit": self.unit})
        self.assertEqual(renewal["_renew"]["provider"], "movahome")
        self.assertEqual(restored, state)
        for request in self.http.post.call_args_list:
            self.assertTrue(request.args[0].startswith("https://eu.iot.mova-tech.com:"))
            self.assertTrue(request.kwargs["verify"])
            self.assertFalse(request.kwargs["allow_redirects"])
            self.assertEqual(request.kwargs["headers"][S[61]], S[62])
        self.assertEqual(self.mqtt.connect_async.call_args.args[0], "node.eu.iot.mova-tech.com")
        self.assertTrue(self.mqtt.tls_set_context.call_args.args[0].check_hostname)
        self.assertEqual(sum("action" in (c.kwargs["data"] or "") for c in self.http.post.call_args_list), 1)

    def test_isolation(self):
        self.assertNotEqual(dreame.unit_id("eu", DID), self.unit)
        dreame_cloud = Cloud(Mock(), "ru", "fake")
        self.assertNotIn(S[61], dreame_cloud.headers("json"))
        self.assertTrue(dreame_cloud.base.startswith("https://ru.iot.dreame.tech:"))
        for region in ("ru", "by", "eu.invalid"):
            result = self.serve({"account": "fake", "password": "unused", "region": region})
            self.assertIn("MOVAhome", result[0]["error"])
        for mova, provider in [(True, "dreamehome"), (False, "movahome")]:
            with self.assertRaises(Failure):
                Cloud.resume(self.http, {"provider": provider, "region": "eu"}, mova=mova)
        self.http.post.assert_not_called()
        self.api.call = Mock(return_value=dict(INFO, bindDomain="node.eu.iot.dreame.tech:8883"))
        with self.assertRaises(Failure):
            self.api.select(DID, MODEL)
        self.mqtt.connect_async.assert_not_called()
        self.api.call.return_value = "https://maps.mova-tech.com.evil.invalid/map"
        with self.assertRaises(Failure):
            dreame_map.fetch_object(self.api, "map")
        self.http.get.assert_not_called()

    def test_catalog_and_dreamehome_link(self):
        self.assertEqual(len(dreame.MOVA_MODELS), 149)
        self.assertFalse(dreame.MODELS.keys() & dreame.MOVA_MODELS.keys())
        for model, p in dreame.MOVA_MODELS.items():
            self.assertIn(p["layout"], ("gen5", "basic", "d9", "d9plain"))
            self.assertTrue(p["name"].startswith("MOVA "))
            self.api.model = model
            self.assertEqual(dreame.Robot(self.api).has_detergent, p["layout"] == "gen5" and p.get("detergent", True))
        cloud = Cloud(Mock(), "eu", "fake")
        cloud.devices = Mock(return_value=[dict(INFO, model="dreame.vacuum.r9406")])
        self.assertTrue(dreame.Robot(cloud).discover()["devices"][0]["supported"])

    def test_map_and_room_guard(self):
        self.api.model, self.api.did = MODEL, DID
        robot = dreame.Robot(self.api)
        robot.unit, robot.last = self.unit, 0
        robot.values = {"fan": 3, "water": 2, "mode": 3, "status": 9, "dock": 0}
        saved = frame(bytes([2] * 180 + [7] * 180), key="map-key")
        live = frame(bytes([1] * 360), {"ris": 2, "rism": saved})
        self.api.send = Mock(side_effect=[current(live), current(live), {"code": 0}])
        self.assertEqual(len(robot.request({"unit": self.unit, "op": "map"})["rooms"]), 2)
        with self.assertRaises(Failure):
            robot.request({"unit": self.unit, "op": "start", "rooms": [3]})
        robot.request({"unit": self.unit, "op": "start", "rooms": [2]})
        self.assertEqual(self.api.send.call_args.args[1]["aiid"], 1)


if __name__ == "__main__":
    unittest.main()
