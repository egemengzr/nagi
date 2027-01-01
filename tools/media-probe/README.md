# Local media comparison

Run from the Mac with the usual SSH destination configured. The host needs FFmpeg with libx264. The Switch needs Python 3, an active Plasma session on display 0, and either Firefox or the additional Qt WebEngine development and QML packages. Neither probe changes the launcher or its default browser.

- `./tools/switch-dev --web-probe` builds a separate Qt Quick test executable. Look for a lavender Qt overlay on top of the video. It closes after 30 seconds.
- `./tools/switch-dev --firefox-probe` opens Firefox with a fresh temporary profile. Close that window after the JSON appears. First-run dialogs may need dismissal.

The Mac generates a silent 8-second 720p30 H.264 clip. Both tests use the same file served by a temporary loopback server. Tap the video if autoplay is blocked. Do not sign in. The temporary Firefox profile may not contain a Widevine CDM installed in a personal profile.

Compare playback, total frames and drops, ideally across several warm runs. A complete run should display about 240 frames. WebGL and MediaCapabilities are signals, not measurements of hardware decoding. An EME configuration check does not request a license or establish playback on any service. Renderer Seccomp mode 2 indicates filtering only. A local test does not establish security update coverage. Avoid exposing an obsolete web engine to remote sites.
