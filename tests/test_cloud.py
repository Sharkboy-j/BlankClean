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
