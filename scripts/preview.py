"""Optional LAN demo for testing on a phone. Only the packaged UI and icons are served."""

import argparse
import socket
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ROUTES = {
    "/": ("build/AllLink.html", "text/html; charset=utf-8"),
    "/static/app.webmanifest": ("static/app.webmanifest", "application/manifest+json"),
    "/static/assets/apple.png": ("static/assets/apple.png", "image/png"),
    "/static/assets/icon.png": ("static/assets/icon.png", "image/png"),
    "/static/assets/icon-512.png": ("static/assets/icon-512.png", "image/png"),
}


class Preview(BaseHTTPRequestHandler):
    def do_GET(self):
        item = ROUTES.get(self.path)
        if not item:
            self.send_error(404)
            return
        payload = (ROOT / item[0]).read_bytes()
        if self.path == "/":
            links = b'<link rel="apple-touch-icon" href="/static/assets/apple.png"><link rel="manifest" href="/static/app.webmanifest">'
            payload = payload.replace(b"</head>", links + b"</head>")
        self.send_response(200)
        self.send_header("Content-Type", item[1])
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        self.wfile.write(payload)


def ip_candidates():
    addresses = set()
    for port in ("en0", "en1", "en2", "en3"):
        try:
            ip = subprocess.check_output(
                ["ipconfig", "getifaddr", port], stderr=subprocess.DEVNULL, text=True
            ).strip()
            if ip:
                addresses.add(ip)
        except (FileNotFoundError, subprocess.CalledProcessError):
            pass
    try:
        addresses.update(socket.gethostbyname_ex(socket.gethostname())[2])
    except OSError:
        pass
    return sorted(ip for ip in addresses if not ip.startswith("127."))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--lan", action="store_true", help="Allow preview from a trusted local network"
    )
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    if not (ROOT / "build/AllLink.html").is_file():
        raise SystemExit("请先运行 python3 scripts/package.py")
    with ThreadingHTTPServer(
        ("0.0.0.0" if args.lan else "127.0.0.1", args.port), Preview
    ) as server:
        if args.lan:
            print(
                "仅在可信局域网中使用。请在同一 Wi-Fi 的手机浏览器中打开电脑的局域网地址。"
            )
            for ip in ip_candidates():
                print(f"http://{ip}:{server.server_port}/")
        print(f"本机打开 http://127.0.0.1:{server.server_port}/")
        print("本服务只提供体验界面。按 Control+C 关闭。")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
