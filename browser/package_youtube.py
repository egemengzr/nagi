"""Build the self-distribution archive locally. No upload or profile changes."""
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

SOURCE = Path(__file__).resolve().parent / "youtube"
ADDON_ID = "youtube@nagi.local"
ASSETS = ("navigation.js", "player.js", "display.js", "content.js", "player.css")


def package(destination):
    manifest = json.loads((SOURCE / "manifest.json").read_text())
    expected = [{"matches": ["https://www.youtube.com/*"], "js": list(ASSETS[:4]),
                 "css": ["player.css"], "run_at": "document_idle"}]
    if manifest["content_scripts"] != expected or manifest["permissions"] != ["storage"]:
        raise ValueError("Review changed content scripts and permissions before packaging")
    manifest["browser_specific_settings"] = {"gecko": {
        "id": ADDON_ID, "strict_min_version": "140.0",
        "data_collection_permissions": {"required": ["none"]},
    }}
    manifest["permissions"].append("nativeMessaging")
    manifest["background"] = {"scripts": ["release.js"]}
    files = {"manifest.json": json.dumps(manifest, indent=2).encode()}
    for name in (*ASSETS, "release.js"):
        files[name] = (SOURCE / name).read_bytes()
    # Fixed metadata keeps repeated builds byte-identical on the same toolchain.
    with ZipFile(destination, "w") as archive:
        for name, data in files.items():
            archive.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED)


if __name__ == "__main__":
    output = SOURCE.parents[1] / "out" / "nagi-youtube.zip"
    output.parent.mkdir(parents=True, exist_ok=True)
    package(output)
    print(output)
