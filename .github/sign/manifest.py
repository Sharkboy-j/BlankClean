"""Sign only the expected, previously verified Desktop artifacts for a stable release."""
import base64
import json
import os
from pathlib import Path
import re
import subprocess

FORMATS = {
    "darwin-aarch64-app": ".app.tar.gz",
    "windows-x86_64-nsis": "setup.exe",
    "windows-x86_64-msi": ".msi",
    "linux-x86_64-appimage": ".AppImage",
    "linux-x86_64-deb": ".deb",
    "linux-x86_64-rpm": ".rpm",
}


def lines(encoded):
    return base64.b64decode(encoded.strip(), validate=True).decode().splitlines()


def generate(root, dist, signer, notes):
    config = json.loads((root / "tauri.conf.json").read_text())
    version = config["version"]
    if not re.fullmatch(r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)", version):
        raise ValueError("A stable release is required")
    if not os.environ.get("TAURI_SIGNING_PRIVATE_KEY"):
        raise ValueError("Missing release signing key")
    key_id = base64.b64decode(lines(config["plugins"]["updater"]["pubkey"])[1])[2:10]
    assets = list(dist.iterdir())
    if len(assets) != 7 or not all(
        p.is_file() and not p.is_symlink() and 0 < p.stat().st_size <= 256 * 1024**2
        and re.fullmatch(r"BlankClean[A-Za-z0-9._+-]+", p.name)
        for p in assets
    ):
        raise ValueError("Unexpected release assets")
    if not (dist / "BlankClean-macOS-arm64.zip").is_file():
        raise ValueError("Missing macOS ZIP")
    platforms = {}
    for target, suffix in FORMATS.items():
        [path] = [p for p in assets if p.name.endswith(suffix)]
        subprocess.run(
            [signer, "signer", "sign", "--app-version", version, path],
            check=True, stdout=subprocess.DEVNULL,
        )
        signature = Path(str(path) + ".sig").read_text().strip()
        info = lines(signature)
        if (len(info) != 4 or base64.b64decode(info[1])[2:10] != key_id
                or f"version:{version}" not in info[2].split("\t")):
            raise ValueError("Wrong signing key or missing version binding")
        platforms[target] = {
            "url": f"https://github.com/tbhworld/BlankClean/releases/download/v{version}/{path.name}",
            "signature": signature,
            "size": path.stat().st_size,
        }
    manifest = {"version": version, "notes": notes.strip()[:4000], "platforms": platforms}
    (dist / "latest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[2]
    generate(root, root / "dist", root / ".github/sign/node_modules/.bin/tauri", os.environ.get("NOTES", ""))
