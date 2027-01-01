# Nagi control and startup contract

**Status** Design target. Device verification is pending.

## Session

Use one per-user Plasma autostart entry after graphical login. Launch fullscreen on the active display even without a dock, network or paired controller. Prevent duplicate instances on session restore. Provide an explicit exit to the desktop and an autostart toggle. Keep the desktop accessible if startup fails.

Recompute layout on display changes. Preserve the active app and selected tile. Test the built-in 1280 × 720 display and record the actual HDMI mode. Never assume a fixed output name.

## Right Joy-Con held upright

| Physical control | Action |
| --- | --- |
| Stick | Move focus between items or keys on the on-screen keyboard |
| A | Select or activate |
| B | Go back one level |
| X | Play or pause in a supported player |
| Y | Search in a supported view |
| Home | Return to the launcher and restore the selected tile |
| Plus | Open quick settings including volume and exit to desktop |
| R and ZR | Previous and next section, or seek in playback |
| SL and SR | Optional volume shortcuts when accessible |

A left controller may add D-pad navigation and duplicate shortcuts. No action depends on a left button or on access to the rail buttons. Keep volume and text entry accessible with the right controller attached.

## Input ownership

Use physical button labels. Switchroot may present a single Joy-Con in sideways orientation after SL + SR. Measure actual axes and button events before applying a rotation. Verify the paired layout separately. Never bind to a fixed js or event number.

Prefer one combined source when it exposes the right controls. Otherwise select the right device directly. Re-evaluate on connection changes. Wait for neutral axes and released buttons before accepting new input. Suppress duplicate desktop actions without disabling a user's normal keyboard or changing system-wide mappings.

The launcher owns grid focus. Each supported app must provide a verified path for navigation, text input, playback and return. Test Home while the browser owns focus. Record missing support explicitly.

## Optional Switchroot X11 Home override

The default launcher leaves global mappings intact. On a dedicated Switch,
the combined Joy-Con driver may map button 12 to Super_L in addition to the
raw SDL event. From the development machine with .nagi-target configured,
run `python3 tools/joycon-home.py install` and reboot after saving work.
The tool uses sudo on the Switch to install one system-wide X11 rule at
`/etc/X11/xorg.conf.d/99-nagi-joycon-home.conf`. The combined controller
will no longer open Plasma's launcher, including outside Nagi. Other buttons
and keyboard shortcuts are unchanged. To undo, run
`python3 tools/joycon-home.py restore` and reboot.

Verify that login starts one fullscreen Nagi, calibrate Home if prompted,
then open Firefox and press Home. Expect Nagi to regain focus without the
Plasma menu. Check both attached and Bluetooth layouts. If the menu still
appears, check the device and Xorg log for the Nagi Joy-Con Home class before
changing any other mappings.
