# YouTube extension · self-distribution

## Build and review

Run `python3 browser/package_youtube.py` at the repository root. Inspect
`out/nagi-youtube.zip` with `unzip -l`. The release contains the four runtime
content scripts, player stylesheet, background script and generated manifest.
It excludes codec overrides, the measurement overlay, test search and native
executable. The package command performs no network requests.

The extension runs on www.youtube.com only. It reads controller state locally
and stores calibration in Firefox extension storage. The native bridge sends
the literal "skip" to the local nagi.youtube_skip host after a controller
action focuses the visible skip button. No analytics or remote configuration.
The native helper is deployed separately on the Switch.

## Signing

Use https://addons.mozilla.org/developers/addon/submit/ and select self-
distribution (On your own). Upload the reviewed ZIP. If reviewer notes are
requested, describe the Switch hardware, controller calibration and native
helper requirement. The JavaScript is plain source. Download the signed XPI.
Keep signing credentials out of the repository. Increment the manifest
version for each subsequent submission and retain the same extension ID.

## Installation boundary

The ZIP is for signing, not permanent installation. Firefox must validate
the signed XPI in each dedicated Nagi profile. Never disable signature
verification. The personal and family profiles retain independent calibration.
Keep the temporary test available until signed-profile playback, Home, restart,
and the native helper have all passed on the device.
