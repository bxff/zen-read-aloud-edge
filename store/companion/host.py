"""One native port, one local player in the user's installed Edge browser."""
import contextlib
import http.server
import json
import os
from pathlib import Path
import queue
import secrets
import struct
import subprocess
import sys
import threading
import time

ROOT = Path(__file__).resolve().parent
ASSETS = {"/": ("index.html", "text/html"), "/style.css": ("style.css", "text/css"),
          "/icon.svg": ("icon.svg", "image/svg+xml"), "/speech.js": ("speech.js", "text/javascript"),
          "/player.js": ("player.js", "text/javascript")}


def launch(url):
    if sys.platform == "darwin":
        args = ["/usr/bin/open", "-b", "com.microsoft.edgemac", url]
    elif os.name == "nt":
        for key in ("PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA"):
            if os.getenv(key):
                exe = Path(os.environ[key]) / "Microsoft/Edge/Application/msedge.exe"
                if exe.is_file():
                    args = [str(exe), url]
                    break
        else:
            raise FileNotFoundError("Microsoft Edge is required.")
    else:
        raise OSError("Unsupported platform.")
    child = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                             stderr=subprocess.DEVNULL)
    if sys.platform == "darwin" and child.wait(timeout=10):
        raise OSError("Could not launch Microsoft Edge.")


def emit(event):
    data = json.dumps(event).encode()
    sys.stdout.buffer.write(struct.pack("=I", len(data)) + data)
    sys.stdout.buffer.flush()


class Player(http.server.BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, code, data=b"", mime="application/json"):
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'self'; "
                         "style-src 'self'; img-src 'self'; connect-src 'self'; "
                         "frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.end_headers()
        with contextlib.suppress(OSError):
            self.wfile.write(data)

    def do_GET(self):
        if self.headers.get("Host") != self.server.authority or self.path not in ASSETS:
            return self.reply(404)
        name, mime = ASSETS[self.path]
        self.reply(200, (ROOT / name).read_bytes(), mime)

    def do_POST(self):
        s = self.server
        if (self.headers.get("Host") != s.authority or self.headers.get("Origin") != s.origin or
                not secrets.compare_digest(self.headers.get("X-Reader", "").encode(), s.token.encode())):
            return self.reply(403)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 512000:
                return self.reply(400)
            event = json.loads(self.rfile.read(size))
            if not isinstance(event, dict):
                return self.reply(400)
        except (ValueError, RecursionError):
            return self.reply(400)
        s.last_seen = time.monotonic()
        if self.path == "/next":
            try:
                command = s.commands.get(timeout=3)
            except queue.Empty:
                command = {}
            return self.reply(200, json.dumps(command).encode())
        if self.path == "/stop":
            s.done.set()
        elif self.path == "/event":
            with s.lock:
                if event.get("kind") == "voices" and event.get("voices"):
                    s.approved.set()
                if not s.approved.is_set():
                    return self.reply(403)
                emit(event)
        else:
            return self.reply(404)
        self.reply(204)


def read_bytes(size):
    # Avoid holding BufferedReader's lock if the player closes before Firefox.
    result = bytearray()
    while len(result) < size:
        part = os.read(sys.stdin.fileno(), size - len(result))
        if not part:
            return None
        result.extend(part)
    return result


def receive(server):
    try:
        while True:
            header = read_bytes(4)
            if not header:
                return
            size, = struct.unpack("=I", header)
            if not 0 < size <= 262144:
                return
            data = read_bytes(size)
            if not data:
                return
            cmd = json.loads(data)
            if server.approved.is_set() and isinstance(cmd, dict):
                server.commands.put(cmd, timeout=1)
    except (ValueError, OSError, queue.Full):
        return
    finally:
        server.done.set()


def main():
    if os.name == "nt":
        import msvcrt
        for stream in (sys.stdin, sys.stdout):
            msvcrt.setmode(stream.fileno(), os.O_BINARY)
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), Player) as server:
        server.authority = "127.0.0.1:%d" % server.server_port
        server.origin = "http://" + server.authority
        server.token = secrets.token_urlsafe(32)
        server.commands = queue.Queue(maxsize=32)
        server.done = threading.Event()
        server.approved = threading.Event()
        server.lock = threading.Lock()
        server.last_seen = time.monotonic()
        threading.Thread(target=server.serve_forever, daemon=True).start()
        threading.Thread(target=receive, args=(server,), daemon=True).start()
        try:
            launch(server.origin + "/#" + server.token)
            while not server.done.wait(.25):
                if time.monotonic() - server.last_seen > 60:
                    break
        finally:
            server.shutdown()


if __name__ == "__main__":
    try:
        main()
    except (OSError, subprocess.TimeoutExpired):
        emit({"kind": "failure", "message": "Could not open the player. Check your Microsoft Edge installation."})
