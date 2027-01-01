#!/usr/bin/env bash
# Install from GitHub as the Plasma user. Only apt runs with elevated privileges.
set -euo pipefail

repo=https://github.com/egemengzr/nagi.git
ref=
check=false
deps=true
fail() { echo "Nagi: $*" >&2; exit 1; }
usage() {
    echo "Usage: bash install.sh [--ref BRANCH_OR_TAG] [--check] [--no-deps]"
    echo "  Default     Verify and install the latest stable ARM64 Debian package"
    echo "  --ref NAME  Build a Git branch or tag from source instead"
    echo "  --check     Verify the release or test a source build without installing"
    echo "  --no-deps   Use installed dependencies without running apt"
}
parse_options() {
    while (( $# )); do
        case $1 in
            --ref) (( $# >= 2 )) || fail "Missing Git branch or tag"; ref=$2; [[ -n $ref ]] || fail "Empty Git ref"; shift ;;
            --check) check=true; deps=false ;;
            --no-deps) deps=false ;;
            -h|--help) usage; exit 0 ;;
            *) usage >&2; exit 2 ;;
        esac
        shift
    done

    [[ -n $ref || $deps == true || $check == true ]] || fail "--no-deps requires --ref"
    [[ -z $ref || ( $ref =~ ^[a-zA-Z0-9_][a-zA-Z0-9_./-]*$ && $ref != *..* ) ]] || fail "Invalid Git ref"
    (( EUID != 0 )) || fail "Run as the signed-in desktop user without sudo"
    [[ $(uname -s) == Linux ]] || fail "Run this installer on the Switch"
    command -v dpkg-query >/dev/null || fail "Expected an Ubuntu or Debian package database"
    if ! $check; then
        export XDG_RUNTIME_DIR="/run/user/$(id -u)"
        export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
        systemctl --user is-active --quiet graphical-session.target ||
            fail "Log in to Plasma first, then run as the same user"
        systemctl --user show-environment | grep -E '^DISPLAY=.+' >/dev/null ||
            fail "No graphical display in the user manager"
    fi
}

# Bootstrap Git first. A branch without an application must not trigger the
# larger SDK installation. Never modify the caller's existing checkout.
updated=false
ensure_packages() {
    local package missing=()
    for package in "$@"; do
        if [[ $(dpkg-query -W -f='${Status}' "$package" 2>/dev/null || true) != "install ok installed" ]]; then
            missing+=("$package")
        fi
    done
    (( ${#missing[@]} )) || return 0
    $deps || fail "Missing packages: ${missing[*]}"
    if ! $updated; then
        sudo apt-get update
        updated=true
    fi
    if [[ ${missing[0]} == firefox ]]; then
        local version
        version=$(LC_ALL=C apt-cache policy firefox | awk '/Candidate:/ {print $2}')
        case $version in
            ""|"(none)"|*snap*) fail "No Firefox desktop package candidate. Install a Switchroot-compatible Firefox and rerun." ;;
        esac
    fi
    sudo apt-get install --no-remove -y "${missing[@]}"
}

# GitHub maintains the latest published release link. A missing or incomplete
# release must never silently install an unreviewed development branch.
download() {
    local base=https://github.com/egemengzr/nagi/releases/latest/download
    if command -v curl >/dev/null; then
        curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 -o "$work/$1" "$base/$1"
    else
        wget --https-only -q -O "$work/$1" "$base/$1"
    fi
}

install_release() {
    local file=nagi-arm64.deb version digest extra unit backup
    [[ $(dpkg --print-architecture) == arm64 ]] || fail "The release requires Debian arm64"
    unit=${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/nagi.service
    backup=$unit.source-backup
    if [[ -L $unit || ( -e $unit && ! -f $unit ) ]]; then
        fail "Unexpected unit path: $unit"
    fi
    if [[ -f $unit ]]; then
        grep -qx '# Managed by Nagi autostart v1' "$unit" &&
            grep -qx 'ExecStart=%h/.local/lib/nagi/nagi' "$unit" ||
            fail "Refusing to replace a custom user unit"
        [[ ! -e $backup && ! -L $backup ]] || fail "Backup already exists: $backup"
    fi
    download "$file.sha256" && download "$file" ||
        fail "Cannot fetch the stable ARM64 release. Check connectivity and published assets."
    read -r digest extra < "$work/$file.sha256" || fail "Invalid checksum file"
    [[ $digest =~ ^[0-9a-f]{64}$ && $extra == "$file" ]] || fail "Invalid checksum metadata"
    printf '%s  %s\n' "$digest" "$work/$file" | sha256sum --check -
    [[ $(dpkg-deb -f "$work/$file" Package) == nagi &&
       $(dpkg-deb -f "$work/$file" Architecture) == arm64 ]] || fail "Wrong package or architecture"
    version=$(dpkg-deb -f "$work/$file" Version)
    [[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "Expected a stable Nagi version"
    echo "Verified Nagi $version (arm64)"
    if $check; then return 0; fi
    if ! command -v firefox >/dev/null; then ensure_packages firefox; fi
    firefox --version || fail "Install a working Firefox build for Switchroot first"
    if ! $updated; then sudo apt-get update; fi
    sudo apt-get install --no-remove -y "$work/$file"
    # Preserve source deployments, profiles and any running media session.
    if [[ -f $unit ]]; then
        systemctl --user disable nagi.service
        mv -n "$unit" "$backup"
        [[ ! -e $unit ]] || fail "Cannot back up the existing launcher unit"
        echo "Source unit saved at $backup"
    fi
    systemctl --user daemon-reload
    local fragment
    fragment=$(systemctl --user show nagi.service --property=FragmentPath --value)
    [[ $fragment == /usr/lib/systemd/user/nagi.service || $fragment == /lib/systemd/user/nagi.service ]] ||
        fail "Unexpected user unit: $fragment"
    systemctl --user enable nagi.service
    if systemctl --user is-active --quiet nagi.service; then
        echo "Nagi is running. The new binary takes effect on next launch."
    else
        if systemctl --user is-failed --quiet nagi.service; then systemctl --user reset-failed nagi.service; fi
        systemctl --user start nagi.service
        sleep 2
        systemctl --user is-active --quiet nagi.service ||
            fail "Startup failed. Check journalctl --user -u nagi.service"
    fi
    echo "Nagi $version installed with automatic login startup."
}

install_source() {
    ensure_packages git ca-certificates
    src=$work/source
    build=$work/build
    git clone --depth 1 --single-branch --branch "$ref" "$repo" "$src"
    for file in CMakeLists.txt tools/autostart.sh tools/nagi.service; do
        [[ -f $src/$file ]] || fail "Missing $file on $ref. Check the release branch."
    done
    revision=$(git -C "$src" rev-parse HEAD)
    echo "Building Nagi $ref ($revision)"

    # Switchroot may pin the Ubuntu Firefox snap transition package. Respect
    # existing package sources and never silently add a PPA or change pinning.
    if ! command -v firefox >/dev/null && ! $check; then
        ensure_packages firefox
    fi
    if ! $check; then
        firefox --version || fail "Install a working Firefox build for Switchroot first"
    fi
    ensure_packages build-essential cmake ninja-build qt6-base-dev qt6-declarative-dev \
        qml6-module-qtquick qml6-module-qtqml qml6-module-qtqml-workerscript \
        qt6-qpa-plugins libsdl2-dev libglib2.0-bin

    cmake -S "$src" -B "$build" -G Ninja -DCMAKE_BUILD_TYPE=Release \
        -DBUILD_TESTING=ON -DNAGI_BUILD_UI=ON
    cmake --build "$build" --parallel 2
    ctest --test-dir "$build" --output-on-failure --no-tests=error
    if $check; then
        echo "Checks passed. No deployment requested."
        exit 0
    fi
    bash "$src/tools/autostart.sh" install "$build/nagi" "$src/tools/nagi.service"
    echo "Installed Nagi $revision for the current user."
}

main() {
    parse_options "$@"
    cache=${XDG_CACHE_HOME:-$HOME/.cache}/nagi-installer
    mkdir -p "$cache"
    work=$(mktemp -d "$cache/build.XXXXXXXX")
    trap 'rm -rf -- "$work"' EXIT
    if [[ -n $ref ]]; then install_source; else install_release; fi
}

# Defer execution until the complete script has arrived when piped into Bash.
main "$@"
