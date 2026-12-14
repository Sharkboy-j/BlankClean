"""Validate the QR device filter and a synthetic encrypted OV71GL map offline."""
from unittest.mock import patch,Mock
from xcloud.device_info import XiaomiDeviceInfo
import cloud
import json,zlib,base64
from xiaomi_vacuum_sdk.map.blob_decryptor import _derive_key,_aes_cbc_encrypt
payload={"width":20,"height":18,"resolution":50,"origin_x":0,"origin_y":0,"map_data":base64.b64encode(zlib.compress(bytes([3]*360))).decode(),"position":{"x":200,"y":150},"paths":{"points":[{"x":50,"y":30},{"x":200,"y":150}]}}
did="100"
key=_derive_key(cloud.MODEL.replace("xiaomi","mi"),did)
data=_aes_cbc_encrypt(zlib.compress(json.dumps(payload).encode()),key)
assert cloud.render(data,did).startswith(b'\x89PNG')
fake=Mock()
fake.start_qr_login.return_value=(b'\x89PNGstub','https://account.xiaomi.com',300)
fake.poll_qr_login.return_value=True
fake.iter_devices.return_value=[XiaomiDeviceInfo(did,"Test",cloud.MODEL,"stub","ru","192.168.10.2"),XiaomiDeviceInfo("102","X20+","xiaomi.vacuum.c102gl","fake","ru"),XiaomiDeviceInfo("200","Other","other","ignored","ru")]
with patch.object(cloud,"output") as write:
    cloud.pair(fake,"ru")
    assert len(write.call_args.kwargs["devices"])==2
    assert write.call_args.kwargs["devices"][1]["model"]=="xiaomi.vacuum.c102gl"
    assert write.call_args.kwargs["devices"][0]["did"]==did
print('Synthetic map and discovery filter OK')

g=cloud.geometry(cloud.render_full(data,did))
assert g["blocks"]==[[0,0,20,18,10]] and g["bot"][:2]==[4,14]
assert g["bounds"]==[0,0,950,850] and g["path"][-1]==[4,14,0]
print("World coordinates, inverse projection and floor runs OK")

import struct
x20="xiaomi.vacuum.c102gl"
raw=struct.pack("<hhBhhhhhhhhhhh",1,1,73,200,150,0,100,100,0,50,20,18,0,0)+bytes([6]*360)+b'{}'
blob=base64.b64encode(zlib.compress(raw))
frame=cloud.render_full(blob,did,x20)
assert frame.png.startswith(b'\x89PNG')
assert cloud.geometry(frame,x20)["blocks"]==[[0,0,20,18,6]]
assert struct.unpack(">I", frame.png[16:20])[0] == 20 * 16 + 2 * round(22 * 16 / 6)
assert cloud.geometry(frame,x20) == cloud.geometry(cloud.renderer().render_map_data(frame.map_data), x20)
with patch.object(cloud, 'renderer') as renderer:
    cloud.render_data(Mock(width=240,height=740))
    renderer.assert_called_once_with(4)
for code in ["b108gl","d109gl","e101gb","d102gl","ov81gl","ov51gl","ov31gl","ov21gl"]:
    model="xiaomi.vacuum."+code
    key=_derive_key(model.replace("xiaomi","mi"),did)
    data=_aes_cbc_encrypt(zlib.compress(json.dumps(payload).encode()),key)
    assert cloud.render_full(data,did,model).png.startswith(b'\x89PNG')
print("Synthetic grid maps and Dreame frame OK")

# Count attempts even on failure. The telemetry pipe may never contain URL or request data.
import io
import contextlib
from requests.exceptions import ConnectionError
session=cloud.metered(cloud.requests.Session())
stream=io.StringIO()
with patch('requests.adapters.HTTPAdapter.send', side_effect=ConnectionError), contextlib.redirect_stderr(stream):
    for url in ('https://example.invalid/fixture?value=private','http://example.invalid/other'):
        try:
            session.get(url,timeout=1)
        except ConnectionError:
            pass
assert stream.getvalue()=='BC_REQUEST\nBC_REQUEST\n'
print('PASS · offline HTTP request count and privacy')

# X90 obtains the current map reference via Xiaomi Home and decodes a cropped LZ4 grid.
from lz4.block import compress as lz4_compress
import deerma_map


def b64(data):
    return base64.b64encode(data).decode()


def header(values):
    return b64(json.dumps(values).encode())


def block(raw):
    return b64(lz4_compress(raw, store_size=False))


grid = dict(width=40, height=28, totalWidth=800, totalHeight=800, xMin=612, yMax=100, resolution=5,
            map=block((bytes([3]*20 + [4]*20))*28))
path = struct.pack("<HHhBHHhB", 109, 163, 0, 0, 110, 164, 0, 128)
x90 = dict(mapData=header(grid), mapExt=dict(mapId=1, saved=1),
           roomInfos=[dict(id=3, name="Kitchen", type=2, prefer=dict(order=1, wind=0)),
                      dict(id=4), dict(id=5, name="Not on plan")],
           chargePos=dict(x=105, y=161), robotPos=dict(x=110, y=164, a=0),
           aiInfos=[dict(label=1, score=87, points=[dict(x=117, y=167)]),
                    dict(label=8, points=[dict(x=111, y=169), dict(x=121, y=171)]),
                    dict(label=0, points=[dict(x=114, y=500)])],
           mapTraceData=header(dict(trace=block(path), totalCount=len(path))),
           unSweepWalls="111,163,111,164", unSweepAreas="101,161,102,161,102,162,101,162")
req = dict(region="ru", did="100", session={}, model="deerma.vacuum.a2505", map="deerma", currentMap=[4, 1])
client = Mock()
reply = dict(did=100, code=0, siid=4, aiid=1, out=[dict(piid=8, value="sample.map")])
client.call_action.return_value = dict(code=0, result=reply)
client.get_map_url.return_value = "https://example.invalid/sample"
with patch.object(cloud, "output") as write, patch.object(cloud.requests, "Session") as session:
    download = session.return_value.__enter__.return_value.get.return_value.__enter__.return_value
    download.status_code = 200
    download.raw.read.return_value = json.dumps(x90).encode()
    cloud.fetch(client, req)
    client.call_action.assert_called_once_with("ru", "100", 4, 1, [])
    client.get_map_url.assert_called_once_with("ru", "sample.map")
    frame = write.call_args.kwargs
    assert frame["floor"] == 1 and frame["saved"] == 1
    assert frame["scene"]["vectorMarkings"] and frame["scene"]["walls"] and frame["scene"]["restricted"]
    plain = deerma_map.decode(json.dumps(dict(x90, unSweepWalls="", unSweepAreas="")))[0]
    assert frame["png"] == cloud.image(cloud.render_data(plain).png)
    assert base64.b64decode(frame["png"]).startswith(b"\x89PNG")
    assert [r["id"] for r in frame["rooms"]] == [3, 4]
    assert frame["rooms"][0]["order"] == 1 and frame["rooms"][0]["wind"] == 0
    scene = frame["scene"]
    assert scene["bounds"] == [5000, -9350, 6950, -8000]
    assert scene["bot"] == [10, 4, 0] and scene["dock"][:2] == [5, 1]
    assert scene["path"] == [[10, 4, 0], [11, 5, 1]]
    assert scene["blocks"] == [[0, 0, 20, 28, 3], [20, 0, 20, 28, 4]]
    assert scene["walls"] == [[[11, 3], [11, 4]]] and len(scene["restricted"]) == 1
    assert scene["obstacles"] == [dict(label=1, score=87, x=17, y=7), dict(label=8, score=None, x=16, y=10)]
    assert scene["pngPadding"] > 0
    download.raw.read.return_value = json.dumps({**x90, "mapData":header({**grid, "width":801})}).encode()
    cloud.fetch(client, req)
    assert "error" in write.call_args.kwargs
    reply["did"] = 101
    cloud.fetch(client, req)
    assert "error" in write.call_args.kwargs and client.get_map_url.call_count == 2
    for changes in ({"currentMap":[2,1]}, {"model":cloud.MODEL}):
        assert cloud.current_map_object(client, {**req, **changes}) is None
    assert client.call_action.call_count == 3
assert not deerma_map.decode(json.dumps({**x90, "mapExt":dict(mapId=1, saved=0)}))[0].segments
print("PASS · X90 Xiaomi Home map, room IDs, path, obstacles, invalid bounds and device isolation")

from deerma_map import decode as decode_deerma
from lz4.block import compress

grid = dict(width=160, height=100, resolution=5, xMin=400, yMax=200,
            totalWidth=800, totalHeight=800,
            map=base64.b64encode(compress(bytes([3])*16000, store_size=False)).decode())
floor = dict(mapData=base64.b64encode(json.dumps(grid).encode()).decode(),
             mapExt=dict(saved=1, mapId=2), roomInfos=[dict(id=3)],
             carpets="210,310,250,310,250,340,210,340,0_1_0_0;260,360,290,360,290,385,260,385",
             thresholds="282,320,319,320,319,320,282,320;272,350,291,350",
             unSweepWalls="230,360,240,380", unSweepAreas="", unMopAreas="")
decoded, _, _, _, _, layers = decode_deerma(json.dumps(floor))
assert layers["carpets"][0] == dict(points=[[10,10],[50,10],[50,40],[10,40]], prefer=[0,1,0,0])
assert layers["carpets"][1]["prefer"] is None
assert layers["thresholds"] == [[[82,20],[119,20],[119,20],[82,20]], [[72,50],[91,50]]]
assert set(layers["editable"]) == {"carpets", "thresholds", "walls", "restricted", "dry"}
scene = cloud.geometry(cloud.render_data(decoded), room_offset=0)
assert scene["walls"] == layers["walls"] == [[[30,60],[40,80]]]
assert type(layers["walls"][0][0][0]) is int
assert scene["bounds"] == [10000,-19950,17950,-15000]
partial = dict(floor, carpets=floor["carpets"]+";invalid", thresholds=None)
del partial["unSweepAreas"]
assert decode_deerma(json.dumps(partial))[-1]["editable"] == ["walls", "dry"]
print("X90 carpet policies, thresholds and partial map layers OK")

# Синтетические события MIoT. Имя карты и сообщения других роботов не выдаются интерфейсу.
from deerma_events import Events

def emit(stream, path, **params):
    stream.receive(path, json.dumps({"params": params}).encode())

stream = Events("100", True)
report = "device/100/up/event_occured/"
emit(stream, report + "4/1", siid=4, eiid=1, arguments=[dict(piid=8, value="private")])
assert stream.changes == {"map": True}
emit(stream, report + "7/1", siid=7, eiid=1, arguments=[dict(piid=2, value=41)])
assert len(stream.results) == 1 and stream.results[0]["code"] == 41
emit(stream, report + "7/1", siid=7, eiid=1, arguments=[dict(piid=2, value=43)])
emit(stream, report + "7/1", siid=7, eiid=1, arguments=[dict(piid=1, value=42)])
assert len(stream.results) == 1
stream = Events("100", False)
emit(stream, report + "4/1", siid=4, eiid=1, arguments=[])
emit(stream, "device/101/up/event_occured/4/3", siid=4, eiid=3, arguments=[dict(piid=6, value=2009)])
assert not stream.changes
emit(stream, report + "4/3", siid=4, eiid=3, arguments=[dict(piid=6, value=2009)])
assert stream.changes == {"status": True, "message": 2009}
stream.changes.clear()
emit(stream, "device/100/up/properties_changed/2/2", siid=2, piid=2, value=7)
assert stream.changes == {"status": True}
print("PASS · X90 event filtering, map permissions and BIT results")
