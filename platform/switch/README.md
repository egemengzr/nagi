# NagiBoot configuration probe

This diagnostic build opens one file on the microSD card. It never modifies
Hekate settings, selects a boot index, or requests a reboot. A match confirms
the expected Noble metadata only. It cannot prove that Linux will boot.

## Build and check

From the repository root, run `./tools/build-nro` with Bash, a C++17 compiler,
and Docker running. The host runs parser tests. A pinned devkitPro container
builds the NRO with libnx in a temporary directory. Docker may need network
access to pull the image before the offline build. No SDK install is needed.

Copy `out/NagiBoot.nro` to `/switch/NagiBoot/NagiBoot.nro` on the SD card.
DBI users can use the SD card file view over MTP. Open NagiBoot in the
Homebrew Menu. Expect the heading, SWR-NOB identifier and Noble boot path.
Press B or + to return. Remove the NRO to uninstall the probe.

If the check fails, report the Nagi commit, Hekate version, and exact message.
The supported file is `/bootloader/ini/L4T-noble.ini`, with a single
`[L4T Ubuntu Noble]` section and exact l4t, id and boot_prefixes fields.
Renamed files, multiple entries and alternative layouts are out of scope.
Do not edit a working boot configuration just to pass this check.
