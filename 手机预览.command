#!/bin/bash
set -e
cd "$(dirname "$0")"
if [[ ! -f build/AllLink.html ]]; then python3 scripts/package.py; fi
exec python3 scripts/preview.py --lan
