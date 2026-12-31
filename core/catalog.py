"""Reference dimensions in W × D × H millimetres. Poses are illustrative, in metres."""

import json
from copy import deepcopy
from pathlib import Path

from core.devices import make_device

CATALOG = json.loads(Path(__file__).with_suffix(".json").read_text(encoding="utf-8"))
MODEL_KEYS = {entry["product"]["key"] for entry in CATALOG}


def sample_devices():
    devices = []
    for entry in deepcopy(CATALOG):
        demo = entry["demo"]
        device = make_device(
            entry["entity_id"],
            demo["name"],
            demo["state"],
            demo["attributes"],
            demo["room"],
        )
        device.update(product=entry["product"], pose=entry["pose"])
        devices.append(device)
    return devices
