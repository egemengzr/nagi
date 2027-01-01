#!/usr/bin/python3 -I
"""One-shot Return for the supervised Firefox test. Accept no key or window arguments."""
import json
import struct
import subprocess
import sys
from pathlib import Path


def send_return(pid, run=subprocess.check_output):
    def query(*args):
        return run(["/usr/bin/xdotool", *args], timeout=1).strip()

    window = query("getactivewindow")
    if not window.isdigit() or query("getwindowpid", window.decode()) != pid:
        return "wrong window"
    if query("getactivewindow") != window:
        return "focus changed"
    query("key", "Return")
    return "sent"


def main():
    result = "unavailable"
    try:
        stream = sys.stdin.buffer
        size, = struct.unpack("=I", stream.read(4))
        if size <= 64 and json.loads(stream.read(size)) == "skip":
            pid = Path(__file__).with_name("firefox.pid").read_bytes().strip()
            if pid.isdigit():
                result = send_return(pid)
    except (OSError, ValueError, struct.error, subprocess.SubprocessError):
        pass
    data = json.dumps(result).encode()
    sys.stdout.buffer.write(struct.pack("=I", len(data)) + data)


if __name__ == "__main__":
    main()
