# YouTube controller check

## Switch OLED baseline

On Kubuntu Noble with X11, YouTube opened in Firefox kiosk and Home returned
to Nagi. The operator estimated 5–10 seconds to open and briefly saw the New
Tab bar. These are observations from a manual run. Startup timing and hiding
the bar are deferred. Right Joy-Con calibration completed in the standalone test.
The signed-out feed was empty and no on-screen keyboard appeared.
Card selection and playback remain unverified.

## Procedure

1. Exit Nagi. Connect the right Joy-Con over Bluetooth. Run
   `./tools/switch-dev --youtube-test` on the development host.
2. On the Switch, dismiss any first-run prompts and select This Firefox in
   about:debugging. Tap Load Temporary Add-on… and select the ZIP inside
   the Nagi-YouTube folder under Home printed in the terminal.
3. Wait for YouTube search results for "nature documentary". Dismiss
   consent dialogs by touch. Stay signed out and wait for thumbnails.
   The test submits this fixed search on install. Kiosk URLs are unchanged.
4. Use A to wake input. Release it and follow the current prompt (A, B, stick right,
   stick down), returning to neutral each time. Move down twice, select a video
   with A and go back with B. Record the last prompt, whether the highlight
   moved and any desktop pointer movement.
5. Close all test Firefox windows with the window controls. The helper removes
   its temporary profile and ZIP on normal exit. Home is handled by Nagi
   and is outside this standalone test.

This command skips the Qt build and CTest. It does not install an extension
in Nagi, change Firefox policy or persist calibration between runs.

## Search diagnostics

The initial Switch run displayed results and thumbnails but reported no visible
cards. The revised selector also accepts title links. If focus still fails,
record the on-screen counts after the results finish loading. Links counts
same-origin video links before layout checks. Nearby counts unique candidates
within one viewport above or below the screen, including the current viewport.
Neither counter contains video IDs or search terms.

## Scroll regression

On Switch OLED the operator confirmed navigation and B to return. During
downward navigation the outline occasionally appeared stationary as the page
scrolled. To distinguish normal scrolling at the viewport edge from lost focus,
follow the video title inside the outline. Move down ten rows, then back up
three. Release the stick and press A. Verify the highlighted video opens and B
returns to results. Repeat while thumbnails are still loading.

## Playback acceptance

Use a regular watch result, outside Shorts. Verify the video fills the tab
without cropping, with captions and no Firefox picture-in-picture hover icon.
The temporary test keeps Firefox's window controls. Kiosk fills the display.

| Input | Playback | Recommendations |
| --- | --- | --- |
| A | Play or pause | Open selected video |
| Left or right | Seek 10 seconds within the current seekable range | Move |
| Up | Press the visible Skip Ad button once if available | Move |
| Down | Hold 400 ms for recommendations. During detected ads, try Skip instead | Move |
| Tap B | Previous history entry | Resume player view |
| Hold B for 650 ms | Restore player view | Restore player view |

Verify a held Up does not click repeatedly. With an unskippable ad, confirm
Up leaves playback unchanged. Check B from a search result and from a related
video separately. The latter returns to the previous video. The PiP preference
is scoped to the disposable test profile. No permanent installation is implied.

## Input recovery

Initial screen fill and suppression of the Firefox PiP toggle were confirmed
on Switch. The operator reported missed calibration taps and loss of player
view during an attempted skip. The exact trigger remains unconfirmed.

Start with a short A press. If the next prompt is B, the wake tap counted.
Check that a short down flick leaves the video in place. Hold down outside
an ad to browse suggestions, then hold B for one second and release. Verify
that the video fills the tab and release does not navigate back a second time.

## Fullscreen and competing layers

The previous fixed-position layout allowed sidebar ads to appear over playback.
On a regular watch page, verify that sidebar content stays behind the player
through ad transitions. Player controls, captions and in-player ads should remain
usable. Firefox may reject an automatic fullscreen request. In that case the
extension promotes the player into a manual popover and shows a Full screen
button for five seconds. Tap it to retry with user activation. Hold B to retry
and reveal the button again if needed. Test recommendations and B to results
from both modes. In the windowed test, browser chrome remains in fallback mode.

## Guide and skip checks

The operator confirmed fullscreen playback on Switch. Ad skipping remains
unverified. During calibration, check that A and B do not toggle YouTube's
side drawer. Once calibrated, open the temporary guide by touch and press B.
The current results page should remain in place.

During an ad, wait until YouTube offers Skip. Tap A or flick Up. On ordinary
videos A still toggles playback. During detected ads A tries Skip instead.
Record the displayed status and whether the ad ended. The previous version
reported "pressed" on Switch even when playback did not change. "Not
found", "not ready", "hidden" and "covered" distinguish missing controls,
disabled controls, invisible controls and hit-test failures respectively.

## Skip outcome check

Press Up once when Skip appears and wait 1.5 seconds after "checking".
A second request during that interval is ignored. No automatic retry is sent.

- Still visible — the control is present and receives focus. Try A once.
- Ad active — no eligible control remains but the player still indicates an ad.
- Ad ended — the player left its detected ad state. Natural completion is possible.
- Button gone — the control disappeared without a reliable initial ad signal.

If "still visible" persists, compare with one direct touch of the same button.
Report whether the original video resumed. A synthetic event is not equivalent
to physical input and the site may ignore it.

## X11 Return and frame drops (temporary test only)

Install xdotool on the Switch. The test registers a unique per-run native
messaging manifest under ~/.mozilla/native-messaging-hosts and removes it on
normal exit. The host accepts only "skip". The extension focuses the visible
skip control. The host checks the active window's PID against the launched
Firefox process and issues Return. Focus checks and key delivery are separate
operations. Keep the test tab in front and avoid switching focus during input.
The previous synthetic sequence left the button visible on Switch.

Try Up once while Skip is enabled. Record the status and actual playback.
If no skip occurs, try touching the same button once. The local overlay
samples Firefox playback quality once per second. Record the dropped/total
pairs after an ad and 60 seconds of playback. Counts accumulate across the tab,
excluding observed transitions, pauses, seeking and counter resets. Ad detection
uses player classes. These counts cannot measure compositor timing or prove
that a stall was caused by decoding. No account or media URL is sent to the host.

## Startup versus sustained loss

Native Return worked on the Switch. The operator saw 23/678 ad frames and
11/244 video frames dropped, then 24/1600 with the lost count stabilizing.
Those cumulative readings do not establish the cause or exact timing.

Use one video for a minute without seeking. First ~10s and later are separate
dropped/total pairs for sampled main video time. The first sample is a baseline.
Whole intervals are assigned by start time. Transitions, invalid deltas and
large time jumps may be omitted. The first line estimates source frame rate
and loss for the current format segment, not display refresh or compositor timing.

Only if loss persists, tap the overlay to reload with AVC preference. This
test-only page script filters selected MediaSource capability queries. It does
not guarantee a codec. The observed source buffer label is ? when unavailable.
Compare matching resolution, frame rate and playback position. Tap again to
restore Auto. The choice is tab-scoped. No Firefox-wide preferences change.

## Switch OLED observations before signing

Ad playback dropped 47 of 605 frames (7.77%). The main video dropped 7 of
252 (2.78%) in the opening sample and 1 of 1300 (0.077%) thereafter. The
operator observed that the later count stopped rising. This single run did
not record the codec, resolution or display timing. Keep ad and startup loss
open for further measurement. Do not force an alternative codec on this basis.
