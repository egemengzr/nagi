# Device test report

Copy this page for a run. Replace each pending result with pass, fail or blocked and attach evidence. Use one line per provider. Record the first failing action and the recovery step.

- Date, revision and tester
- Console, OS image, kernel and desktop session
- Dock, display mode and audio output
- Controller connection and desktop mappings
- Provider, browser or player and version

| ID | Procedure | Expected result | Result |
| --- | --- | --- | --- |
| T01 | Start three sessions from login | One fullscreen launcher opens each time with one visible selection | Pending |
| T01a | Confirm Exit to desktop and wait ten seconds | No automatic restart until the next login | Pending |
| T01b | At an idle launcher with no player open, run `systemctl --user kill --kill-whom=main --signal=SIGKILL nagi.service` on the test device | A new launcher PID appears after four seconds | Pending |
| T01c | Disconnect SSH and sign in once offline in handheld and docked modes | One launcher appears on the active display | Pending |
| T02 | Tap each direction, hold, release and try an incomplete row | One step per tap, bounded repeat, no lost focus or pointer | Pending |
| T03 | Open and return ten times, including rapid A presses | One launch per activation, same tile restored, unrelated windows intact | Pending |
| T04 | Browse, play for 20 minutes, pause, resume, go back and return | Audio and video work on the active output with just the right Joy-Con | Pending |
| T05 | Disconnect and reconnect while holding A | Navigation recovers without an unintended launch | Pending |
| T06 | Start a missing app, then close a running app unexpectedly | Error or recovery is visible and another tile remains usable | Pending |
| T07 | Disconnect network during a stream | User can return without a keyboard and retry after reconnection | Pending |
| T08 | Disable autostart and sign in again | Desktop is accessible without the launcher | Pending |
| T09 | Pair only the right Joy-Con using SL + SR and hold it upright | All four physical directions work as held. Printed A selects and B goes back. Home returns without opening the Plasma menu. | Pending |
| T10 | Attach both controllers and leave the left one untouched | Every daily action still works, including search and playback controls | Pending |
| T11 | Add and remove the left controller during navigation | Optional shortcuts appear or disappear without duplicate input or lost focus | Pending |
| T12 | Dock and undock during playback and again on the grid | Video fits the active screen, sound follows output and focus survives | Pending |
| T13a | Boot with Bluetooth Joy-Con reconnecting during login. Wait 15 seconds after the controller connects | Calibration appears without a launcher restart. If it fails, capture tools/input-report before restarting | Pending |
| T13b | Move slowly from center to right over two seconds, center, then repeat downward | Each sweep advances exactly one prompt. Home returns from Firefox without opening Plasma | Pending |
| T13 | Log in with no controller, then connect one | One fullscreen instance accepts input without restarting | Pending |

Repeat T01–T07 on the OLED panel and HDMI TV. Record independent results for each display and service. Include search with text input in T04. Test cold boot as well as session restart.

## Conclusion

Record supported providers, open issues, untested configurations and rollback steps. Do not claim a pass for a partially completed row.

## Prior cold boot observation

The launcher was focused with zero open input handles. The Bluetooth right
Joy-Con was readable and opened in a separate SDL process. Restarting the
service restored calibration. Home returned from Firefox without opening
Plasma. The timing of seat permissions relative to discovery is unconfirmed.

## Controller wake prompt

On the latest reboot the detached controller was powered off. Waking it
brought up calibration. This differs from the earlier connected-device case.
The launcher reports detection only. It cannot tell power loss from pairing
or input permission failures.

- Boot with the right controller off. Expect a connection prompt after two
  seconds without an eligible SDL device. Press and release A. Expect the
  prompt to close and calibration to start on a fresh process.
- Tap Continue without controller. Verify keyboard navigation and connect
  the controller later. F6 explicit keyboard mode suppresses the prompt.
- With the prompt visible, press Enter once. No service should launch.
  Tap Exit to desktop on the next disconnected startup. Verify no restart.
