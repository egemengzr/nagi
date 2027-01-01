#!/usr/bin/env bash
# Invoked by switch-dev on the target. Stop immediately on build or test failure.
set -euo pipefail
mode=${1:?Missing run mode}
cd "$HOME/.cache/nagi-dev"
if [[ $mode == web || $mode == firefox || $mode == youtube ]]; then
    export DISPLAY=:0 XDG_RUNTIME_DIR="/run/user/$(id -u)"
    export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
    if [[ $mode == youtube ]]; then
        exec python3 source/browser/youtube_test.py
    fi
    if [[ $mode == web ]]; then
        cmake -S source/media-probe -B probe-build -G Ninja -DCMAKE_BUILD_TYPE=Release
        cmake --build probe-build --parallel 2
    fi
    exec python3 source/media-probe/run.py "$mode"
fi
cmake -S source -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON -DNAGI_BUILD_UI=ON
cmake --build build --parallel 2
ctest --test-dir build --output-on-failure
if [[ $mode == install ]]; then
    exec bash source/autostart.sh install build/nagi source/nagi.service
fi
if [[ $mode == test ]]; then exit 0; fi
export DISPLAY=:0
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
if [[ ! -S $XDG_RUNTIME_DIR/bus ]]; then
    echo "Log in to Plasma as the SSH user first." >&2
    exit 1
fi
if [[ $mode == windowed ]]; then exec build/nagi --windowed; fi
exec build/nagi
