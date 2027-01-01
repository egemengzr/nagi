# ARM64 package for Ubuntu Noble

## Build and review

The ARM64 Debian package workflow runs on pull requests to dev and main,
pushes to those branches and version tags. It also supports manual runs
once the workflow is on the default branch. It uploads an Actions artifact
for 14 days. On a version tag it also prepares a draft GitHub Release. Publication is
manual. Neither the package nor the checksum is independently signed.

Build on Ubuntu 24.04 ARM64 with the README build dependencies, dpkg-dev
and desktop-file-utils. From the repository root run

```sh
cmake -S . -B build-deb -G Ninja -DCMAKE_BUILD_TYPE=Release -DNAGI_BUILD_DEB=ON
cmake --build build-deb --parallel 2
ctest --test-dir build-deb --output-on-failure --no-tests=error
cpack --config build-deb/CPackConfig.cmake -G DEB -B out
```

Branch builds append a Debian prerelease suffix such as `~ci14.2`.
A tag must match the CMake project version, for example `v0.1.0`.
Bump that version before starting development after a release. The build
checks package metadata and installs, smoke-tests and removes the package
in a fresh ARM64 Ubuntu container. Display, controller, login and streaming
checks on the Switch remain separate.

## Install from a trusted workflow run

Select the intended commit in GitHub Actions. Download the artifact from
that run and extract it into an empty folder on the Switch. The checksum
checks transfer integrity. Only use builds from reviewed code. Never install
an unreviewed pull request artifact as root.

```sh
sha256sum -c nagi_*.deb.sha256 && sudo apt install ./nagi_*_arm64.deb
```

The package installs /usr/bin/nagi, a desktop entry, a license and a user
unit. Firefox must be available separately. The package does not install
the YouTube extension, native helper or X11 overrides. Test the binary
with `/usr/bin/nagi` after closing other instances.

## Optional login startup

A previous source deployment has a higher priority per-user service.
Check `systemctl --user cat nagi.service` before switching. If the unit
under ~/.config/systemd/user is the Nagi source installer's managed file,
exit Nagi and back up that override first. Skip this block on a fresh install.

```sh
unit="$HOME/.config/systemd/user/nagi.service"
grep -qx '# Managed by Nagi autostart v1' "$unit" &&
  test ! -e "$unit.source-backup" &&
  systemctl --user disable --now nagi.service &&
  mv "$unit" "$unit.source-backup"
```

Run as the Plasma user. Confirm ExecStart points to /usr/bin/nagi.

```sh
systemctl --user daemon-reload
systemctl --user cat nagi.service
systemctl --user enable --now nagi.service
```

Updates take effect at the next launch. To remove the package, disable the
service first if enabled, then run `sudo apt remove nagi`. To restore a
backed-up source unit, move it back without overwriting any other unit,
reload the user manager and re-enable it. Browser profiles remain in place.

## Maintainer release checklist

1. Merge reviewed changes into main. Confirm that the project version is new
   and the package passed on Ubuntu ARM64. Protect version tags from other
   writers. Never create release tags for unreviewed code.
2. Push the matching stable tag, for example v0.1.0. Only a tag push runs
   the draft job. Its checkout must be an ancestor of origin/main.
3. In the draft check install.sh, nagi-arm64.deb and nagi-arm64.deb.sha256.
   Verify the package on a Switch before publishing. A rerun of the draft
   job alone cannot reuse a different run attempt's artifact. Rerun the full
   workflow if needed and inspect any existing draft before retrying.
4. Publish the reviewed release as latest. Run `bash install.sh --check`
   against the public downloads. The default installer never falls back to
   compiling from a moving branch when downloads fail.
