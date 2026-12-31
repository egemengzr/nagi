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
| T13 | Log in with no controller, then connect one | One fullscreen instance accepts input without restarting | Pending |

Repeat T01–T07 on the OLED panel and HDMI TV. Record independent results for each display and service. Include search with text input in T04. Test cold boot as well as session restart.

## Conclusion

Record supported providers, open issues, untested configurations and rollback steps. Do not claim a pass for a partially completed row.
