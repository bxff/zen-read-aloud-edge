"""Relay framed JSON between the two browser native messaging ports."""
import contextlib
import json
import multiprocessing.connection as ipc
import os
from pathlib import Path
import secrets
import struct
import subprocess
import sys
import threading
import time

ROOT = Path(__file__).resolve().parent
ADDRESS = ROOT / "player.json"
MAX = 512000


def read_native():
    def read(size):
        data = bytearray()
        while len(data) < size:
            part = os.read(0, size - len(data))
            if not part:
                raise EOFError
            data.extend(part)
        return data

    size, = struct.unpack("=I", read(4))
    if not 0 < size <= MAX:
        raise ValueError("Invalid frame")
    return json.loads(read(size))


def emit(message):
    data = json.dumps(message).encode()
    frame = memoryview(struct.pack("=I", len(data)) + data)
    while frame:
        written = os.write(1, frame)
        if not written:
            raise BrokenPipeError
        frame = frame[written:]


def launch():
    if sys.platform == "darwin":
        args = ["/usr/bin/open", "-g", "-b", "com.microsoft.edgemac"]
    else:
        for key in ("PROGRAMFILES(X86)", "PROGRAMFILES", "LOCALAPPDATA"):
            if os.getenv(key):
                exe = Path(os.environ[key]) / "Microsoft/Edge/Application/msedge.exe"
                if exe.is_file():
                    args = [str(exe)]
                    break
        else:
            raise FileNotFoundError("Microsoft Edge is required.")
    subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                     stderr=subprocess.DEVNULL)


def edge():
    # Only the Edge extension owns the listening side. Keep its random endpoint
    # and credentials in the current user's private application directory.
    key = secrets.token_bytes(32)
    with ipc.Listener(("127.0.0.1", 0), authkey=key) as listener:
        port = listener.address[1]
        tmp = ADDRESS.with_suffix(f".{os.getpid()}.tmp")
        with tmp.open("x") as f:
            json.dump([port, key.hex()], f)
        tmp.replace(ADDRESS)
        lock = threading.Lock()
        active = None
        session = 0

        def relay():
            nonlocal active, session
            while True:
                try:
                    conn = listener.accept()
                except (OSError, EOFError, ipc.AuthenticationError):
                    continue
                with conn:
                    with lock:
                        session += 1
                        active = conn
                        emit({"type": "open", "session": session})
                    try:
                        while True:
                            command = json.loads(conn.recv_bytes(MAX))
                            if command.get("type") in ("speak", "cancel", "pause", "resume"):
                                emit({**command, "session": session})
                    except (EOFError, OSError, ValueError):
                        pass
                    finally:
                        with lock:
                            active = None
                            emit({"type": "close", "session": session})

        threading.Thread(target=relay, daemon=True).start()
        try:
            while True:
                event = read_native()
                with lock:
                    if active is not None and event.pop("session", None) == session:
                        with contextlib.suppress(OSError):
                            active.send_bytes(json.dumps(event).encode())
        finally:
            with contextlib.suppress(OSError, ValueError):
                if json.loads(ADDRESS.read_text())[0] == port:
                    ADDRESS.unlink()


def connect():
    # Both peers authenticate. Never unpickle messages on this local channel.
    for attempt in range(55):
        try:
            port, key = json.loads(ADDRESS.read_text())
            return ipc.Client(("127.0.0.1", port), authkey=bytes.fromhex(key))
        except (OSError, ValueError, EOFError, ipc.AuthenticationError):
            if attempt == 0:
                launch()
            time.sleep(.2)
    raise TimeoutError


def firefox():
    done = threading.Event()

    def forward():
        try:
            while True:
                conn.send_bytes(json.dumps(read_native()).encode())
        except (EOFError, OSError, ValueError):
            done.set()

    with connect() as conn:
        threading.Thread(target=forward, daemon=True).start()
        while not done.is_set():
            if conn.poll(.1):
                emit(json.loads(conn.recv_bytes(MAX)))


if __name__ == "__main__":
    if os.name == "nt":
        import msvcrt
        for stream in (sys.stdin, sys.stdout):
            msvcrt.setmode(stream.fileno(), os.O_BINARY)
    else:
        os.umask(0o077)
    try:
        if sys.argv[1:2] == ["--edge"]:
            edge()
        else:
            firefox()
    except (OSError, EOFError, ValueError):
        if sys.argv[1:2] != ["--edge"]:
            with contextlib.suppress(OSError):
                emit({"kind": "failure", "message": "Check the 1.1 helper and Read Aloud Companion for Edge, then reopen the reader."})
