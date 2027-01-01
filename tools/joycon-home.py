"""Manage the optional Switchroot Xorg override over an interactive SSH session."""
from pathlib import Path
import re
import shlex
import subprocess
import sys

# This isolated program runs on the Switch. The destination and contents are
# fixed. Never edit the vendor file or replace an unrelated administrator rule.
REMOTE = r'''
from pathlib import Path
import re
import sys

def configure(action, root):
    path = root / "etc/X11/xorg.conf.d/99-nagi-joycon-home.conf"
    rule = b"""# Nagi Joy-Con Home v1
Section "InputClass"
    Identifier "Nagi Joy-Con Home"
    MatchProduct "Nintendo Switch Combined Joy-Cons"
    MatchIsJoystick "on"
    MatchDevicePath "/dev/input/js*"
    Option "MapButton12" "none"
EndSection
"""
    if path.is_symlink() or (path.exists() and
            (not path.is_file() or path.read_bytes() != rule)):
        raise SystemExit("Refusing to change an unmanaged path: " + str(path))
    if action == "restore":
        path.unlink(missing_ok=True)
        return
    if action != "install":
        raise SystemExit("Unknown action")
    vendor = root / "usr/share/X11/xorg.conf.d/50-joystick.conf"
    blocks = re.findall(r'(?is)Section\s+"InputClass"(.*?)EndSection', vendor.read_text())
    if not any("Nintendo Switch Combined Joy-Cons" in block and
               re.search(r'(?im)^\s*Option\s+"MapButton12"\s+"key=133"', block)
               for block in blocks):
        raise SystemExit("Expected Switchroot Home mapping not found. No change made.")
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    # Publish the complete configuration without overwriting an existing file.
    import tempfile
    import os
    with tempfile.NamedTemporaryFile(dir=path.parent) as tmp:
        tmp.write(rule)
        tmp.flush()
        os.fchmod(tmp.fileno(), 0o644)
        os.link(tmp.name, path)

if __name__ == "__main__":
    configure(sys.argv[1], Path("/"))
'''


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in ("install", "restore"):
        raise SystemExit("Usage: python3 tools/joycon-home.py install|restore")
    target = (Path(__file__).resolve().parents[1] / ".nagi-target").read_text().strip()
    if not re.fullmatch(r"([a-zA-Z0-9_][a-zA-Z0-9_.-]*@)?[a-zA-Z0-9][a-zA-Z0-9.-]*", target):
        raise SystemExit("Invalid SSH destination in .nagi-target")
    command = shlex.join(["sudo", "/usr/bin/python3", "-I", "-S", "-c", REMOTE, sys.argv[1]])
    subprocess.run(["ssh", "-t", "-x", "-a", "-o", "ClearAllForwardings=yes",
                    target, command], check=True)
    print("Joy-Con Home configuration ready. Restart X11 or reboot to apply.")


if __name__ == "__main__":
    main()
