#!/usr/bin/env bash
# Install from GitHub as the Plasma user. Only apt runs with elevated privileges.
set -euo pipefail

repo=https://github.com/egemengzr/nagi.git
ref=main
check=false
deps=true
fail() { echo "Nagi: $*" >&2; exit 1; }
usage() {
    echo "Usage: bash install.sh [--ref BRANCH_OR_TAG] [--check] [--no-deps]"
    echo "  --check     Fetch, build and test without installing or changing packages"
    echo "  --no-deps   Use installed dependencies without running apt"
}
while (( $# )); do
    case $1 in
        --ref) (( $# >= 2 )) || fail "Missing Git branch or tag"; ref=$2; shift ;;
        --check) check=true; deps=false ;;
        --no-deps) deps=false ;;
        -h|--help) usage; exit 0 ;;
        *) usage >&2; exit 2 ;;
    esac
    shift
done

[[ $ref =~ ^[a-zA-Z0-9_][a-zA-Z0-9_./-]*$ && $ref != *..* ]] || fail "Invalid Git ref"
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

ensure_packages git ca-certificates
cache=${XDG_CACHE_HOME:-$HOME/.cache}/nagi-installer
mkdir -p "$cache"
work=$(mktemp -d "$cache/build.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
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
