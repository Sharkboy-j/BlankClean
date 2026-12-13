"""Exercise release signing and Tauri's native updater in a disposable directory on macOS."""
import json
import os
from pathlib import Path
import runpy
import subprocess
import tempfile
from threading import Thread
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

root = Path(__file__).resolve().parents[1]
sign = root / ".github/sign"
tools = runpy.run_path(str(sign / "manifest.py"))
cli = sign / "node_modules/.bin/tauri"


def run():
    with tempfile.TemporaryDirectory() as temp:
        base = Path(temp)
        key = base / "test.key"
        subprocess.run([cli, "signer", "generate", "--ci", "-w", key], check=True,
                       stdout=subprocess.DEVNULL)
        config = json.loads((root / "tauri.conf.json").read_text())
        config["version"] = "9.0.0"
        config["plugins"]["updater"]["pubkey"] = (base / "test.key.pub").read_text().strip()
        (base / "tauri.conf.json").write_text(json.dumps(config))
        dist = base / "dist"
        dist.mkdir()
        (dist / "BlankClean-macOS-arm64.zip").write_bytes(b"fixture")
        for suffix in tools["FORMATS"].values():
            (dist / ("BlankClean-" + suffix)).write_bytes(b"fixture")
        tar = dist / "BlankClean-.app.tar.gz"
        src = os.environ.get("UPDATE_TEST_APP_DIR")
        if not src:
            src = base / "src"
            exe = src / "BlankClean.app/Contents/MacOS/BlankClean"
            exe.parent.mkdir(parents=True)
            exe.write_bytes(b"fixture")
        subprocess.run(["tar", "-czf", tar, "-C", src, "BlankClean.app"],
                       env=dict(os.environ, COPYFILE_DISABLE="1"), check=True)
        os.environ["TAURI_SIGNING_PRIVATE_KEY"] = key.read_text().strip()
        os.environ["TAURI_SIGNING_PRIVATE_KEY_PASSWORD"] = ""
        tools["generate"](base, dist, cli, "Release test")
        del os.environ["TAURI_SIGNING_PRIVATE_KEY"]
        manifest = json.loads((dist / "latest.json").read_text())
        assert len(manifest["platforms"]) == 6 and len(list(dist.glob("*.sig"))) == 6
        mac = manifest["platforms"]["darwin-aarch64-app"]
        package = tar.read_bytes()

        class Files(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_GET(self):
                if self.path in ["/good", "/wrong-version", "/tamper"]:
                    app = dict(mac, url=origin + ("/bad" if self.path == "/tamper" else "/package"))
                    version = "9.0.1" if self.path == "/wrong-version" else "9.0.0"
                    body = json.dumps(dict(manifest, version=version,
                                          platforms={"darwin-aarch64-app": app})).encode()
                elif self.path == "/package":
                    body = package
                elif self.path == "/bad":
                    body = bytes([package[0] ^ 1]) + package[1:]
                else:
                    self.send_error(404)
                    return
                self.send_response(200)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        with ThreadingHTTPServer(("127.0.0.1", 0), Files) as server:
            origin = "http://127.0.0.1:" + str(server.server_port)
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                env = dict(os.environ, BC_TEST_ENDPOINT=origin, BC_TEST_PATH=temp, NO_PROXY="127.0.0.1")
                subprocess.run(["cargo", "test", "--release", "--locked", "signed_install_fixture",
                                "--", "--ignored"], cwd=root, env=env, check=True)
                output = base / "target/BlankClean.app"
                assert (output / "Contents/MacOS/BlankClean").read_bytes() == (
                    Path(src) / "BlankClean.app/Contents/MacOS/BlankClean").read_bytes()
                if os.environ.get("UPDATE_TEST_APP_DIR"):
                    subprocess.run(["codesign", "--verify", "--deep", "--strict", output], check=True)
                print("PASS: six targets signed, tampering rejected, isolated macOS install verified")
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    run()
