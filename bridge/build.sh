#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
python -m PyInstaller --clean -y --noupx --onedir --add-data "$PWD/bridge/dreame_models.json:." --add-data "$PWD/bridge/mova_models.json:." --add-data "$PWD/bridge/trouver_models.json:." --collect-submodules deebot_client --collect-submodules tuya_sharing --name CloudBridge --specpath build --distpath build/dist --workpath build/tmp bridge/cloud.py
