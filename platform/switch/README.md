# NagiBoot 0.1.1 — OLED boot trial

## Purpose and scope

Request a single Hekate boot into Switchroot Ubuntu Noble from Horizon.
The target is an OLED (Aula, Mariko) already configured to return to Hekate
6.5.3 on Restart. Erista, Lite and other models are deliberately excluded
from this first hardware trial. No payload injection or persistent INI edits
are involved. The application cannot identify the installed bootloader version.

## Build and deploy

Run `./tools/build-nro` from the repository root with a host C++17 compiler
and Docker. The script runs parser and simulated RTC tests before the pinned
devkitPro container builds `out/NagiBoot.nro`. The source mount is read-only.
Keep the previous probe if you want to restore it. Copy the new binary to
`/switch/NagiBoot/NagiBoot.nro` on the SD card. Eject the volume before
leaving USB storage mode. Do not replace the bootloader or any INI files.

## Hardware acceptance

1. Confirm ordinary Restart opens Hekate and manually verify Noble still boots
   from More Configs. Confirm the default boot is the menu (autoboot=0).
2. Return to emuMMC. Save and close games. Use handheld mode for this trial.
   Launch NagiBoot in the Homebrew Menu. Releasing A and pressing B or + must
   exit without requesting a reboot.
3. Reopen, release A and hold A for two seconds while focused. Expect a system
   restart into Ubuntu, then Nagi if its user service is enabled. A Linux
   restart can select Linux again via its own r2p settings.
4. After a full shutdown, confirm the usual cold boot menu is unchanged.
   Report the exact message and boot destination on failure. If restoration is
   unverified, a pending choice may survive. Hold VOL- during Hekate startup
   to enter its menu. Do not repeatedly retry a failing RTC transaction.

## Design and failure handling

This build accepts only one non-dot INI in /bootloader/ini, L4T-noble.ini.
It checks the Noble section, id, L4T flag, boot prefix and a nonempty uImage.
It does not authenticate SD contents. Extra INIs disable restart to avoid
guessing Hekate's ordinal. Never remove a working configuration to pass the check.

After confirmation, close files and release the application's SD mount. The
MAX77620 RTC alarm registers carry the Hekate request. Writing the request
disables the two alarm comparators, which can affect scheduled wake events.
Read back the complete alarm banks before asking Horizon to restart. If staging
fails or shutdown is refused, attempt to restore and verify the snapshot.
Another service can modify alarms concurrently. A lost power supply or a failed
restore can leave a pending request. An accepted restart is not proof of a boot.

Protocol references for maintainers

- [Hekate 6.5.3 RTC layout](https://github.com/CTCaer/hekate/blob/v6.5.3/bdk/rtc/max77620-rtc.h)
- [RTC request consumption](https://github.com/CTCaer/hekate/blob/v6.5.3/bdk/rtc/max77620-rtc.c)
- [Boot entry selection](https://github.com/CTCaer/hekate/blob/v6.5.3/bootloader/main.c)

## Optional HOME shortcut on emuMMC

The display name is Nagi. Keep the binary at `/switch/NagiBoot/NagiBoot.nro`
across upgrades. A forwarder points to that path. The application still requires
a deliberate two-second hold before restarting.

Installing a forwarder modifies console title records. Back up emuMMC first.
This method is optional, unofficial and untested on some firmware versions.
Keep using the Homebrew Menu if you prefer to avoid title changes.

1. Copy Nagi to the path above. Copy [HomeTile v0.6.3](https://github.com/Amir-Ehsani/HomeTile-switch/releases/tag/v0.6.3)
   to `/switch/HomeTile/HomeTile.nro`. Verify its release digest.
2. Check the Atmosphère version suffix is E. Hold R while launching a normal
   installed game through profile selection. Start HomeTile from the resulting
   full-memory Homebrew Menu. Album mode cannot install this shortcut.
3. Select Nagi, confirm the path and press A. Stop on an unrelated title
   collision. Return to HOME and launch Nagi. Test B to cancel before rebooting.
4. To remove the shortcut, select Nagi in HomeTile and use X. Keep the NRO
   for Homebrew Menu use. After an icon change, replace the managed shortcut.

The editable mark is icon.svg. Builds use the checked-in baseline RGB JPEG.
Regenerate from this directory with librsvg and ImageMagick if the art changes.

```sh
rsvg-convert icon.svg | magick - -alpha off -strip -sampling-factor 4:2:0 -interlace none -quality 94 icon.jpg
```

## v0.2.0 target — Add to HOME from NagiBoot

**Planned.** The current release still uses the optional HomeTile flow above.
The goal is to let someone with a single right Joy-Con add Nagi to HOME once,
without installing a separate shortcut manager.

On the first eligible launch from the Homebrew Menu, offer **Add to HOME**
and **Skip**. Explain that installation registers a title on emuMMC. Keep
installation separate from the hold-to-restart action. Remember Skip and
provide a way to reopen setup. A launch from HOME should go directly to
the existing boot screen.

### Acceptance tests

| Scenario | Expected result |
| --- | --- |
| Clean emuMMC, full application mode | After confirmation, exactly one Nagi tile opens the boot screen. B cancels and holding A boots Noble. |
| Skip or cancel | No title changes. Normal boot remains available without repeated prompts. |
| Album mode | Explain how to enter full application mode. Keep the existing boot action usable. |
| Existing Nagi or HomeTile shortcut | Reuse the working shortcut. Never silently replace it or create a duplicate. |
| Unknown ownership, ambiguous target, or unconfirmed emuMMC | Disable installation and explain why. Leave all titles intact. |
| Ubuntu updates the NRO at the same path | The existing tile launches the updated binary without reinstallation. |
| Interrupted installation | Report the failure, preserve unrelated titles and allow a safe retry after checking current state. |

Before shipping, document dependency licenses, supported firmware, recovery
and removal of Nagi-owned shortcuts. Record hardware results separately for
a fresh install and an upgrade from HomeTile.
