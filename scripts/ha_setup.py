"""Read-only Home Assistant inventory, live monitor and explicit local setup."""

import argparse
import asyncio
import getpass
import io
import os
import sys
import tempfile
from datetime import datetime
from pathlib import Path

import httpx
from dotenv.parser import parse_stream

from core.adapters.home_assistant import (
    MockHomeAssistantAdapter,
    RealHomeAssistantAdapter,
    entity_ids,
)
from core.config import settings
from core.devices import OFFLINE, matches

ACTIONS = {
    "turn_on": "开",
    "turn_off": "关",
    "set_brightness": "亮度",
    "set_color_temp": "色温",
    "set_hvac_mode": "模式",
    "set_temperature": "温度",
    "open_cover": "展开",
    "close_cover": "收起",
    "stop_cover": "停止",
    "set_position": "位置",
}


def safe(text):
    return "".join(c for c in str(text) if c.isprintable())[:100]


def describe(d):
    a = d["attributes"]
    parts = [d["state"]]
    for key, label, unit in (
        ("current_temperature", "室温", "°"),
        ("temperature", "设定", "°"),
        ("brightness", "亮度", "%"),
        ("color_temp_kelvin", "色温", "K"),
        ("current_position", "位置", "%"),
    ):
        if key in a:
            parts.append(f"{label} {a[key]}{unit}")
    if "set_temperature" in d["capabilities"]:
        parts.append(
            f"范围 {a.get('min_temp', 16)}–{a.get('max_temp', 30)}°，步长 {a.get('target_temp_step', 1)}°"
        )
    if a.get("hvac_modes"):
        parts.append("/".join(a["hvac_modes"]))
    return " · ".join(safe(p) for p in parts)


def print_inventory(devices):
    print(
        f"找到 {len(devices)} 个支持的实体，以下是设备能力。检查过程不会发送控制指令。"
    )
    for n, d in enumerate(devices, 1):
        ops = "、".join(ACTIONS[k] for k in d["capabilities"]) or "只读"
        print(
            f"{n:>3}  {safe(d['name'])}  [{d['entity_id']}]  {ops}\n     {describe(d)}"
        )
    if not devices:
        print("请核对 Home Assistant 中的设备、实体类型、账号权限和 HA_ENTITIES。")


def choose(devices, raw):
    try:
        nums = {int(n.strip()) for n in raw.replace("，", ",").split(",")}
    except ValueError:
        raise ValueError("请填写设备序号，多个用逗号分隔") from None
    if not nums or min(nums) < 1 or max(nums) > len(devices):
        raise ValueError("序号超出清单范围")
    return sorted(devices[n - 1]["entity_id"] for n in nums)


def save_selection(path, url, token, ids):
    # Validate before touching disk. Ignore neither malformed entries nor duplicates.
    if path.is_symlink():
        raise ValueError("请手动处理符号链接形式的 .env")
    if not ids or any(not entity_ids(eid) or "," in eid for eid in ids):
        raise ValueError("请选择至少一个有效实体")
    RealHomeAssistantAdapter(url, token, ",".join(ids))
    values = {
        "HA_URL": url,
        "HA_TOKEN": token,
        "HA_MODE": "real",
        "HA_READ_ONLY": "true",
        "HA_ENTITIES": ",".join(ids),
    }
    if any("${" in v for v in values.values()):
        raise ValueError("请勿在配置中使用变量插值")
    original = path.read_text(encoding="utf-8") if path.exists() else ""
    kept = []
    for entry in parse_stream(io.StringIO(original)):
        if entry.error:
            raise ValueError("现有 .env 含无法解析的行，已取消保存")
        if (entry.key or "").upper() not in values:
            kept.append(entry.original.string)
    content = "".join(kept)
    if content and not content.endswith("\n"):
        content += "\n"
    for k, v in values.items():
        quoted = v.replace("\\", "\\\\").replace("'", "\\'")
        content += f"{k}='{quoted}'\n"
    with tempfile.NamedTemporaryFile(
        mode="w",
        encoding="utf-8",
        dir=path.parent,
        prefix=".env.alllink-",
        delete=False,
    ) as f:
        tmp = Path(f.name)
        try:
            f.write(content)
            f.flush()
            os.fsync(f.fileno())
            f.close()
            os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)


async def watch(adapter, eid, seconds):
    if not entity_ids(eid) or "," in eid:
        raise ValueError("请只填写一个实体 ID")
    print(f"只读观察 {seconds} 秒。用原厂 App 或物理面板调整设备，按 Ctrl+C 可退出。")
    async with adapter.client() as client:
        prev = None
        changes = 0
        end = asyncio.get_running_loop().time() + seconds
        while True:
            d = await adapter.read(client, eid)
            if not d:
                raise ValueError("未找到该实体，请检查设备清单和 ID")
            line = describe(d)
            if line != prev:
                if prev is not None:
                    changes += 1
                print(datetime.now().strftime("%H:%M:%S"), line, flush=True)
                prev = line
            remain = end - asyncio.get_running_loop().time()
            if remain <= 0:
                break
            await asyncio.sleep(min(2, remain))
    print(f"观察到 {changes} 次状态变化。没有变化时请核对实体和网关上报。")


async def demo():
    adapter = MockHomeAssistantAdapter()
    print("本机离线自检 · 使用模拟设备，不连接外部服务")
    for eid, op, value in (
        ("climate.living", "turn_off", None),
        ("climate.living", "turn_on", None),
        ("climate.living", "set_hvac_mode", "heat"),
        ("climate.living", "set_temperature", 24.5),
        ("light.living_room_main", "set_brightness", 35),
        ("light.living_room_main", "set_color_temp", 4500),
    ):
        await adapter.execute(eid, op, value)
        d = next(d for d in await adapter.list_devices() if d["entity_id"] == eid)
        if not matches(d, op, value):
            raise ValueError("自检失败 · " + op)
        print(f"通过  {d['name']} · {ACTIONS[op]}   {describe(d)}")
    print("离线自检通过。实际设备请先做只读接入，再用原厂 App 核对上报。")


async def run(args):
    if args.demo:
        await demo()
        return
    url = settings.ha_url
    if args.setup:
        url = (
            input(
                f"Home Assistant 根地址 [回车沿用 {safe(url) if not any(c in url for c in '@?#') else '已配置地址'}]  "
            ).strip()
            or url
        )
    token = settings.ha_token if url == settings.ha_url else ""
    if not token or args.new_token:
        if not sys.stdin.isatty():
            raise ValueError("请在本机终端运行，或在中枢本地设置 HA_TOKEN")
        token = getpass.getpass("Home Assistant 长期访问令牌（输入隐藏）  ").strip()
    adapter = RealHomeAssistantAdapter(
        url,
        token,
        "" if args.setup else settings.ha_entities,
        settings.ha_drying_racks,
        inventory=args.setup,
    )
    if args.watch:
        await watch(adapter, args.watch, args.seconds)
        return
    devices = await adapter.list_devices()
    print_inventory(devices)
    missing = adapter.allowed - {d["entity_id"] for d in devices}
    if missing:
        print("清单内未识别的实体  " + ", ".join(sorted(missing)))
    if not devices or missing:
        raise ValueError("接入检查未通过，请先核对清单")
    offline = sum(d["state"] in OFFLINE and d["domain"] != "scene" for d in devices)
    print(f"已连通 Home Assistant，{offline} 个实体暂不可用。")
    if not args.setup:
        return
    raw = input("选择要加入 AllLink 的设备序号，逗号分隔，直接回车退出  ").strip()
    if not raw:
        return
    ids = choose(devices, raw)
    print("选中  " + ", ".join(ids))
    if (
        input(
            "将更新当前目录 .env 内的连接和设备清单，并启用只读模式。输入 保存 继续  "
        ).strip()
        != "保存"
    ):
        return
    save_selection(Path(".env"), url, token, ids)
    print("已保存。重启中枢后请在「设置」检查只读接入。已有环境变量优先于文件。")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument(
        "--demo", action="store_true", help="本地模拟自检，无需 Home Assistant"
    )
    modes.add_argument(
        "--setup", action="store_true", help="交互选择实体并保存为只读接入"
    )
    modes.add_argument(
        "--watch", metavar="ENTITY_ID", help="只读查看单台设备的状态变化"
    )
    parser.add_argument(
        "--seconds", type=int, default=60, help="观察时长（1 到 600 秒）"
    )
    parser.add_argument(
        "--new-token", action="store_true", help="在本机重新输入访问令牌"
    )
    args = parser.parse_args()
    if not 1 <= args.seconds <= 600:
        parser.error("观察时间应为 1 到 600 秒")
    try:
        asyncio.run(run(args))
        return 0
    except httpx.HTTPStatusError as exc:
        code = exc.response.status_code
        print(
            "授权无效，请检查 HA_TOKEN 或使用 --new-token"
            if code in (401, 403)
            else f"上游响应 {code}，请核对根地址和实体"
        )
    except httpx.HTTPError:
        print("无法连接 Home Assistant，请检查服务、地址、端口与证书")
    except (KeyboardInterrupt, EOFError):
        print("\n已退出")
    except (OSError, UnicodeError):
        print("无法处理本地配置，请检查路径、权限和编码")
    except ValueError as exc:
        print(safe(exc))
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
