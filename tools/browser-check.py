"""Read-only Switchroot diagnostics. Run on the Switch as the Plasma user.

Only report known launcher names and aggregate flag counts. Never print URLs,
profile data, full command lines or environment values.
"""
import gzip
import os
import platform
import subprocess
from collections import Counter
import shutil
from pathlib import Path


def report():
    candidates = [Path("/usr/share/applications/chromium-streaming.desktop")]
    for name in ("chromium-browser-stable", "chromium-browser", "chromium"):
        path = shutil.which(name)
        if path:
            candidates.append(Path(path))
    for location in ("/etc/chromium.d", "/etc/chromium-browser", "/etc/chromium-browser.d"):
        candidates.extend(Path(location).glob("*"))
    for location in ("/etc/default/chromium", "/etc/default/chromium-browser",
                     "~/.config/chromium-flags.conf", "~/.config/chromium-browser-flags.conf"):
        candidates.append(Path(location).expanduser())

    hits = 0
    for path in candidates:
        try:
            if not path.is_file() or path.stat().st_size > 1024 * 1024:
                continue
            if b"--no-sandbox" in path.read_bytes():
                print("Flag reference (may be conditional):", path.name)
                hits += 1
        except OSError:
            continue
    print("Launcher/config references:", hits)

    kernel_report()
    process_report()


def kernel_report():
    """Check available config sources without changing namespace or LSM policy."""
    version = platform.release()
    print("Kernel:", version)
    names = ("SECCOMP", "SECCOMP_FILTER", "NAMESPACES", "USER_NS", "PID_NS", "NET_NS")
    for config in (Path("/proc/config.gz"), Path("/boot/config-" + version),
                   Path("/lib/modules") / version / "build/.config"):
        try:
            reader = gzip.open if config.suffix == ".gz" else open
            with reader(config, "rt", errors="replace") as stream:
                lines = set(stream.read().splitlines())
        except (OSError, EOFError):
            continue
        print("Config source:", config)
        for name in names:
            key = "CONFIG_" + name
            state = "yes" if key + "=y" in lines else (
                "no" if "# " + key + " is not set" in lines else "unknown")
            print(key, state)
        break
    else:
        print("Kernel config unavailable")
    for item in ("user/max_user_namespaces", "kernel/unprivileged_userns_clone",
                 "kernel/apparmor_restrict_unprivileged_userns"):
        try:
            print(item, (Path("/proc/sys") / item).read_text().strip())
        except OSError:
            print(item, "unavailable")
    if shutil.which("dpkg-query"):
        result = subprocess.run(["dpkg-query", "-W", "-f=${Package} ${Version} ${db:Status-Status}\n",
                                 "chromium*", "libchromium*"], capture_output=True, text=True)
        for line in result.stdout.splitlines():
            if line.endswith(" installed"):
                print(line)


def process_report(root=Path("/proc")):
    """Never treat missing command-line flags as evidence of active isolation."""
    modes = Counter()
    flags = Counter()
    family = browsers = 0
    for proc in root.glob("[0-9]*"):
        try:
            if proc.stat().st_uid != os.getuid():
                continue
            name = (proc / "comm").read_text().strip().lower()
            if not name.startswith(("chrome", "chromium")):
                continue
            args = (proc / "cmdline").read_bytes().split(b"\0")
        except OSError:
            continue
        if not args[0] or b"crashpad" in args[0]:
            continue
        for arg in args:
            flag = arg.partition(b"=")[0]
            if flag in (b"--no-sandbox", b"--disable-seccomp-filter-sandbox",
                        b"--disable-setuid-sandbox", b"--disable-namespace-sandbox"):
                flags[flag.decode()] += 1
        if b"--type=renderer" in args:
            try:
                fields = dict(line.split(":", 1) for line in
                              (proc / "status").read_text().splitlines() if ":" in line)
                mode = fields.get("Seccomp", "").strip()
            except OSError:
                mode = ""
            modes[{"0": "off", "1": "strict", "2": "filter"}.get(mode, "unknown")] += 1
        elif not any(arg.startswith(b"--type=") for arg in args):
            browsers += 1
            family += any(arg.startswith(b"--user-data-dir=") and
                          arg.endswith(b"/youtube-family") for arg in args)
    print("Browser processes:", browsers, "family:", family)
    print("Flags across browser and child processes:", dict(flags))
    print("Renderer Seccomp modes:", dict(modes) or "no renderer observed")
    print("Compare with chrome://sandbox. A filter alone does not prove isolation.")


if __name__ == "__main__":
    report()
