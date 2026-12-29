"""Keep hub credentials outside the web root. Never serve them over HTTP."""

import os
import secrets
from pathlib import Path

from core.config import settings

data = Path(settings.data_dir).resolve()
data.mkdir(parents=True, exist_ok=True, mode=0o700)


def hub_secret():
    if settings.hub_token.strip():
        return settings.hub_token.strip()
    path = data / "hub-token"
    if not path.exists():
        with os.fdopen(
            os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w"
        ) as f:
            f.write(secrets.token_urlsafe(24))
    return path.read_text().strip()


token = hub_secret()
if len(token) < 16 or not token.isascii():
    raise RuntimeError("请设置至少 16 个 ASCII 字符的 HUB_TOKEN，或留空自动生成")


def allowed(header):
    return secrets.compare_digest(header.encode(), ("Bearer " + token).encode())
