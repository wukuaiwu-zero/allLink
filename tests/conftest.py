"""Isolate settings before any test imports the hub or adapters."""

import os
import tempfile

storage = tempfile.TemporaryDirectory()
os.environ.update(
    DATA_DIR=storage.name,
    HA_MODE="mock",
    LLM_API_KEY="",
    HUB_TOKEN="",
    HUB_ADVERTISE_IP="",
    HA_TOKEN="",
    HA_ENTITIES="",
    HA_READ_ONLY="true",
    HA_URL="http://ha.invalid",
    HA_DRYING_RACKS="",
)
