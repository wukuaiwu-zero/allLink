"""Run python -m scripts.demo to refresh the offline fixtures in isolated mock mode."""

import json
import os
import tempfile
from pathlib import Path

from scripts.android_assets import refresh


def build():
    with tempfile.TemporaryDirectory() as temp:
        os.environ.update(DATA_DIR=temp, HA_MODE="mock", HUB_TOKEN="", LLM_API_KEY="")
        from core.catalog import sample_devices
        from core.scenes import sample_scenes

        home = {
            "devices": sample_devices(),
            "scenes": [dict(id=key, **scene) for key, scene in sample_scenes().items()],
            "events": [],
            "mode": "mock",
            "llm": False,
        }
        output = Path(__file__).resolve().parents[1] / "static/assets/sample.js"
        output.write_text(
            "const sampleHome = "
            + json.dumps(home, ensure_ascii=False, indent=2)
            + ";\n"
        )
        refresh()


if __name__ == "__main__":
    build()
