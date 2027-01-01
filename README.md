# Nagi

A controller-first entertainment launcher for Nintendo Switch running Linux.
This early build provides a fullscreen grid, right Joy-Con calibration, keyboard navigation and managed Firefox kiosk sessions.

**Hardware verification pending.** Opening a website does not establish DRM playback or controller navigation inside the browser. Keep a keyboard available to switch back with Alt+Tab. Calibration across launcher restarts and translated catalogs are pending. See the [target controls](docs/controls.md) and [test plan](docs/device-test.md).

## ARM64 Debian package

For Ubuntu 24.04 on ARM64, see the [package guide](docs/debian-package.md)
for GitHub Actions artifacts, local builds and migration from a source install.

## Install or update from GitHub

Run on Switchroot Kubuntu 24.04 as the signed-in Plasma X11 user. An SSH
session for that same account also works. Close any manually launched Nagi
instance first. Once the installer and application are available on main,
download the installer with wget and run it without sudo.

```sh
wget -O nagi-install.sh https://raw.githubusercontent.com/egemengzr/nagi/main/install.sh &&
bash nagi-install.sh
```

To review the script before running it, run the download separately and use
`less nagi-install.sh`. For development, use the branch containing install.sh
in the download URL and pass the same name with `--ref`. Prefer a reviewed
release tag for reproducible installs. Run the installer again to update.
The script prints the resolved Git revision. A running Nagi keeps its current
version until you exit and start it again or sign in next time.

- `bash install.sh --ref dev` selects a branch or tag instead of main.
- `bash install.sh --check --ref dev` builds and tests without installing
  packages, writing user services or starting Nagi. Dependencies must exist.
- `bash install.sh --no-deps` deploys without invoking apt.

Each run uses a fresh shallow clone under the user's cache and removes its
temporary build directory on exit. The installer requests sudo only for
missing packages and their APT index refresh. It uses configured sources.
If Switchroot blocks Firefox, install a compatible desktop Firefox first.
No PPA, kernel, Xorg, browser profile or extension settings are changed by
the installer. Only the launcher and its Plasma user service are deployed.
The YouTube extension and native helper remain separate.

See [automatic startup](#automatic-startup-on-plasma) for paths and recovery.
To disable future starts from the Switch, run
`systemctl --user disable nagi.service` and select Exit to desktop.

## Build on Switchroot Kubuntu 24.04

Target C++20, CMake 3.22+, Qt Quick 6.4+ and SDL 2.24+. Build as your desktop user. Install a supported Firefox build and confirm that `firefox --version` works before launching services. There is no fallback to Chromium.

```sh
sudo apt install build-essential cmake ninja-build qt6-base-dev qt6-declarative-dev \
    qml6-module-qtquick qml6-module-qtqml qml6-module-qtqml-workerscript \
    qt6-qpa-plugins libsdl2-dev libglib2.0-bin
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build --parallel 2
ctest --test-dir build --output-on-failure
./build/nagi --windowed
```

Run from the Plasma session. For SSH, use the same user and verify the display with `loginctl` first. On display 0, run `DISPLAY=:0 ./build/nagi`. Omit `--windowed` to start fullscreen. The launcher takes one session lock. Close any running instance before testing.

## Develop from macOS or Linux

Install the build dependencies above and `rsync` on the Switch. Sign in to Plasma on display `:0`. On the development machine, use Bash, OpenSSH and rsync. You can leave Qt off this machine.

From the checkout, replace the example with the SSH destination for the Plasma user. The ignored file holds one destination, never a password. You can also pass a destination as the final argument or set `NAGI_TARGET`.

```sh
printf '%s\n' 'user@switch-host' > .nagi-target
./tools/switch-dev --test-only
./tools/switch-dev --windowed
./tools/switch-dev
```

Run one session at a time. The helper opens a temporary SSH connection, mirrors CMakeLists.txt, src, ui, tests and the device runner, then builds with two jobs. It includes uncommitted source changes. Keep credentials outside those directories. On failure it stops before launch. Close the app or use Ctrl+C to end the session.

The device cache at `~/.cache/nagi-dev` is disposable. Files removed locally are deleted from its managed source mirror on the next run. Never store edits there. To start clean, close Nagi and move that directory aside. If SSH cannot access the display, verify the account and display with `loginctl` and run `DISPLAY=:0 glxinfo -B` before retrying.

## Automatic startup on Plasma

Close any manually launched Nagi instance. With Plasma signed in, run
`./tools/switch-dev --autostart` from the development machine. This builds
and runs the tests before installing a separate copy for the current user.
The launcher starts immediately and on subsequent graphical logins. Existing
autologin and screen lock settings are unchanged. Select **Exit to desktop**
and confirm to stay on the desktop until the next login.

- Disable future starts with `./tools/switch-dev --no-autostart`. The current
  session and Firefox profiles are preserved.
- Run `--autostart` again to deploy an update. A running service keeps the old
  binary until its next launch. Exit it before starting a manual dev session.
- On the Switch, use `systemctl --user start nagi.service` to reopen Nagi.
  Check `systemctl --user status nagi.service` and
  `journalctl --user -u nagi.service -n 40 --no-pager` to diagnose failures.
  After resolving repeated failures use `systemctl --user reset-failed nagi.service`
  before starting it again.

The unit at `~/.config/systemd/user/nagi.service` starts
`~/.local/lib/nagi/nagi` with the desktop manager's display environment.
A failed launch or crash triggers another attempt after four seconds.
Three starts within 60 seconds exhaust the budget. A normal exit stays closed.
The service requires a systemd-managed graphical session. This does not install
the YouTube add-on or persist the launcher's SDL calibration across restarts.

## First run

Hold the right Joy-Con upright. Release all controls, press and release A, then B, then move the stick right and down, centering it after each movement. Finally press Home or any distinct button to return from Firefox. Pick an unused button if Plasma intercepts Home. Reconnecting the same controller layout preserves the mapping until Nagi exits. One input device is read at a time. A detached right controller takes priority on discovery, followed by the combined controller and the serial right controller.

Use the stick to move, A to open and B to dismiss or return to the first tile. Select Exit twice to close. F6 switches between controller and keyboard mode. Use arrows, Enter and Escape in keyboard mode. F11 toggles fullscreen. If Plasma also reacts to the controller, check the Switchroot desktop mapper before testing. Nagi does not change global input settings.

A launch error can mean a missing Firefox executable, an inaccessible profile or a browser crash. A successful launch cannot establish that a page loaded. Do not submit cookies or account details with a bug report.

## Development checks

CTest runs the input and navigation tests with an SDL virtual joystick. The UI build also loads QML offscreen and tests process ownership and profile selection against a temporary Firefox stand-in. Neither check verifies hardware acceleration. To run only the C++ tests on a machine with SDL2 and no Qt SDK, use a separate build directory.

```sh
cmake -S . -B build/core -G Ninja -DNAGI_BUILD_UI=OFF
cmake --build build/core
ctest --test-dir build/core --output-on-failure
```

## Removal

Running from the build directory installs no services or system files. Close Nagi and remove the generated build directory. If you explicitly installed with `cmake --install build --prefix "$HOME/.local"`, remove only the installed `$HOME/.local/bin/nagi` executable. Nagi keeps its Firefox profiles under the application data directory, normally `~/.local/share/nagi/firefox`. Removing the application does not erase these profiles.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and open pull requests against `dev`. Nagi is licensed under [Apache-2.0](LICENSE). Third-party applications and services retain their own terms.

## Browser sessions

Firefox runs as an independent kiosk process for the selected service. The launcher stays alive behind it. Only the return button is handled by Nagi while browsing. Home requests termination of the owned process, **closing playback** and restoring selection. It does not pause or suspend a tab. Close the kiosk with Alt+F4 if the controller layout changes or a system shortcut interferes. Exit the browser before stopping the development session.

YouTube defaults to Family each time. Personal, Netflix and Max use the personal Firefox profile. Family has its own Firefox profile. No credentials are imported from Chromium or the desktop. Both profiles are available to the same Linux user. This is convenience separation, not a PIN lock.

Check Home on a signed-out YouTube page first, then reopen the other profile. Confirm the original tile stays selected and unrelated Firefox windows remain open. Record playback separately for each provider. A fresh profile can show onboarding or DRM prompts. An eight-second local H.264 clip does not certify streaming support.

## Experimental YouTube navigation

The optional desktop extension in `browser/youtube` is separate from the kiosk. It is not automatically installed. The prototype handles video cards, not search, account menus or provider dialogs. Test the pure navigation logic on the development host with `node --test tests/youtube.test.cjs` (Node 20+). Browser diagnostics and the standalone Qt media experiment remain development tools.
