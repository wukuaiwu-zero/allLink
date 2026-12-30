#!/bin/bash
set -u
cd "$(dirname "$0")" || exit 1
python="${ALLLINK_PYTHON:-.venv/bin/python}"
if [ ! -x "$python" ]; then python=python3; fi
if ! "$python" -c 'import sys,httpx,pydantic_settings,dotenv,uvicorn; assert sys.version_info >= (3,11)' 2>/dev/null; then
  echo '请先按 README 在项目根目录安装 Python 3.12 和 .venv 依赖。'
  read -r -p '按回车退出 ' answer
  exit 1
fi
while true; do
  printf '\nAllLink  ·  设备联调\n\n'
  echo '  1   离线自检     使用模拟空调和灯，不连接家庭网络'
  echo '  2   只读接入     输入 Home Assistant 地址，选择设备并确认保存'
  echo '  3   读取设备     检查当前清单、在线状态和支持的操作'
  echo '  4   观察变化     用原厂 App 操作，观察 60 秒'
  echo '  5   只读中枢     在本机启动服务，按 Control+C 停止'
  echo '  0   退出'
  printf '\n'
  read -r -p '请选择 [1]  ' choice || exit 0
  case "${choice:-1}" in
    1) "$python" -m scripts.ha_setup --demo ;;
    2) "$python" -m scripts.ha_setup --setup ;;
    3) "$python" -m scripts.ha_setup ;;
    4) read -r -p '完整实体 ID  ' eid || exit 0
       "$python" -m scripts.ha_setup --watch "$eid" ;;
    5) echo '浏览器打开 http://127.0.0.1:8000/ 。配对密钥默认保存在 .alllink/hub-token。仅 Home Assistant 接入为只读，音箱和电脑另有独立权限。'
       HA_MODE=real HA_READ_ONLY=true LLM_API_KEY='' "$python" -m scripts.ha_setup && HA_MODE=real HA_READ_ONLY=true LLM_API_KEY='' "$python" -m uvicorn core.main:app --host 127.0.0.1 --port 8000 ;;
    0) exit 0 ;;
    *) echo '请输入 0 到 5 之间的数字。' ;;
  esac
done
