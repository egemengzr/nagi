"""Serve the two local test files on a random loopback port, without account data."""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import threading

HERE = Path(__file__).resolve().parent
PREFIX = "/" + secrets.token_hex(20) + "/"
FIELDS = ("secure", "h264", "mseH264", "aac", "webgl", "widevine", "decoding",
          "playback", "frames", "dropped", "seconds")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        if self.path == PREFIX:
            file, mime = HERE / "index.html", "text/html"
        elif self.path == PREFIX + "clip.mp4":
            file, mime = HERE / "clip.mp4", "video/mp4"
        else:
            self.send_error(404)
            return
        size = file.stat().st_size
        start, end = 0, size - 1
        requested = self.headers.get("Range")
        if requested:
            try:
                unit, values = requested.split("=", 1)
                first, last = values.split("-", 1)
                start = int(first) if first else max(0, size - int(last))
                if first and last:
                    end = min(int(last), end)
                if unit != "bytes" or not 0 <= start <= end < size:
                    raise ValueError
            except ValueError:
                self.send_error(416)
                return
        self.send_response(206 if requested else 200)
        if requested:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Type", mime)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Content-Security-Policy",
                         "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src 'self'; connect-src 'self'")
        self.end_headers()
        try:
            with file.open("rb") as stream:
                stream.seek(start)
                self.wfile.write(stream.read(end - start + 1))
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_POST(self):
        if self.path != PREFIX + "report" or self.headers.get("Origin") != self.server.origin:
            self.send_error(403)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 4096:
                raise ValueError
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError
        except (ValueError, RecursionError):
            self.send_error(400)
            return
        report = {key: data[key] for key in FIELDS if type(data.get(key)) in (str, int, bool, float)}
        print(json.dumps(report, indent=2), flush=True)
        self.server.received = True
        self.send_response(204)
        self.end_headers()


def main(mode):
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server, tempfile.TemporaryDirectory() as profile:
        server.received = False
        server.origin = f"http://127.0.0.1:{server.server_port}"
        url = server.origin + PREFIX
        env = os.environ.copy()
        if mode == "web":
            if env.get("QTWEBENGINE_DISABLE_SANDBOX") or env.get("QTWEBENGINE_CHROMIUM_FLAGS"):
                sys.exit("Use a clean shell without Qt WebEngine overrides.")
            command = ["probe-build/nagi_probe", url]
        elif mode == "firefox":
            command = ["firefox", "--no-remote", "--profile", profile, url]
            print("Close the temporary Firefox window after the report.", flush=True)
        else:
            sys.exit("Unknown probe")
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            result = subprocess.run(command, env=env)
        finally:
            server.shutdown()
        if result.returncode or not server.received:
            sys.exit(f"Probe incomplete (exit {result.returncode}, report {server.received})")


if __name__ == "__main__":
    main(sys.argv[1])
