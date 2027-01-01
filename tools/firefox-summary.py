"""Filter Firefox about:support JSON on the device. Never echo the raw clipboard."""
import json
import shutil
import subprocess
import sys

FIELDS = ("hasSeccompBPF", "hasSeccompTSync", "hasUserNamespaces",
          "canSandboxContent", "canSandboxMedia", "contentSandboxLevel",
          "effectiveContentSandboxLevel")


def summary(data):
    if not isinstance(data, dict) or not all(isinstance(data.get(k), dict)
                                             for k in ("application", "graphics")):
        raise ValueError("Unexpected format")
    graphics = data["graphics"]
    sandbox = data.get("sandbox") or {}
    result = {"version": data["application"].get("version")}
    for field in FIELDS:
        value = sandbox.get(field)
        result[field] = value if type(value) in (bool, int) else None
    for field in ("windowLayerManagerType", "webgl1Renderer", "webgl2Renderer"):
        result[field] = graphics.get(field)
    for feature in (graphics.get("featureLog") or {}).get("features", []):
        if feature.get("name") in ("HARDWARE_VIDEO_DECODING", "WEBRENDER", "HW_COMPOSITING"):
            result[feature["name"]] = feature.get("status")
    return {k: v[:200] if isinstance(v, str) else v if type(v) in (bool, int) else None
            for k, v in result.items()}


def main():
    if shutil.which("xclip"):
        command = ["xclip", "-selection", "clipboard", "-o"]
    elif shutil.which("xsel"):
        command = ["xsel", "--clipboard", "--output"]
    else:
        sys.exit("Install xclip on the Switch with sudo apt install xclip")
    try:
        raw = subprocess.check_output(command, stderr=subprocess.DEVNULL, timeout=8)
        report = summary(json.loads(raw))
    except (ValueError, TypeError, AttributeError, OSError, subprocess.SubprocessError):
        sys.exit("No readable report. Tap Copy raw data to clipboard in about:support and retry.")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
