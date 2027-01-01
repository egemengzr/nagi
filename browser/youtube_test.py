"""Run an isolated Firefox controller check without changing kiosk profiles."""

import json
from pathlib import Path
import shutil
import subprocess
import tempfile
from uuid import uuid4
from zipfile import ZipFile

SOURCE = Path(__file__).resolve().parent / "youtube"


def package(destination, host=None):
    """Open YouTube after temporary installation so the first page gets the scripts."""
    manifest = json.loads((SOURCE / "manifest.json").read_text())
    manifest["browser_specific_settings"] = {
        "gecko": {
            "id": "youtube-test@nagi.local",
            "data_collection_permissions": {"required": ["none"]},
        }
    }
    manifest["background"] = {"scripts": ["start.js"]}
    manifest["content_scripts"][0]["js"].append("quality.js")
    manifest["content_scripts"].append({
        "matches": ["https://www.youtube.com/*"],
        "run_at": "document_start", "world": "MAIN", "js": ["codec-test.js"],
    })
    bridge = ""
    if host:
        manifest["permissions"].append("nativeMessaging")
        bridge = """
browser.runtime.onMessage.addListener(async (message, sender) => {
    if (message !== "skip" || !sender.tab?.active || sender.frameId !== 0 ||
        !sender.url?.startsWith("https://www.youtube.com/")) return "inactive";
    return browser.runtime.sendNativeMessage(HOST, "skip");
});
""".replace("HOST", json.dumps(host))
    with ZipFile(destination, "w") as archive:
        archive.writestr("manifest.json", json.dumps(manifest))
        archive.writestr("start.js", bridge + """
browser.runtime.onInstalled.addListener(({reason}) => {
    // Fresh profiles can have an empty feed and no on-screen keyboard.
    if (reason === "install") {
        browser.tabs.create({url: "https://www.youtube.com/results?search_query=nature+documentary"});
    }
});
""")
        # Keep the temporary package aligned with the production content assets.
        for content in manifest["content_scripts"]:
            for name in content["js"] + content.get("css", []):
                archive.write(SOURCE / name, name)


def main():
    # Keep the picker target visible under Home, even with hidden files disabled.
    with tempfile.TemporaryDirectory(prefix="Nagi-YouTube-", dir=Path.home()) as root:
        folder = Path(root)
        profile = folder / "profile"
        profile.mkdir()
        # Suppress Firefox's hover overlay only in the disposable test profile.
        (profile / "user.js").write_text(
            'user_pref("media.videocontrols.picture-in-picture.video-toggle.enabled", false);\n'
        )
        addon = folder / "Nagi-YouTube.zip"
        if not Path("/usr/bin/xdotool").is_file():
            raise SystemExit("Install xdotool on the Switch with sudo apt install xdotool")
        # Register a unique host only for this run. Never overwrite user files.
        name = "nagi_skip_" + uuid4().hex
        registry = Path.home() / ".mozilla/native-messaging-hosts"
        registry.mkdir(parents=True, exist_ok=True)
        entry = registry / (name + ".json")
        helper = folder / "skip_host.py"
        shutil.copyfile(SOURCE.parent / "skip_host.py", helper)
        helper.chmod(0o700)
        package(addon, name)
        with entry.open("x") as handle:
            json.dump({"name": name, "description": "Nagi test Return",
                       "path": str(helper), "type": "stdio",
                       "allowed_extensions": ["youtube-test@nagi.local"]}, handle)
        try:
            print(f"Load Temporary Add-on… → {addon}", flush=True)
            print("Close Firefox to end the test. Nagi Home is inactive here.", flush=True)
            with subprocess.Popen(["firefox", "--no-remote", "--profile", str(profile),
                                   "about:debugging#/runtime/this-firefox"]) as child:
                (folder / "firefox.pid").write_text(str(child.pid))
                if child.wait():
                    raise SystemExit("Firefox ended unsuccessfully")
        finally:
            entry.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
