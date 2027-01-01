#!/usr/bin/env bash
# Use real SHA-256 on a fixture, with network, package and service calls stubbed.
set -euo pipefail
cd "$(dirname "$0")/.."
workdir=$(mktemp -d)
trap 'rm -rf "$workdir"' EXIT
export HOME="$workdir/home" XDG_CONFIG_HOME="$workdir/config" XDG_CACHE_HOME="$workdir/cache"
export LOG="$workdir/log" PATH="$workdir/bin:$PATH"
mkdir -p "$HOME" "$workdir/bin" "$XDG_CONFIG_HOME/systemd/user"
cat > "$workdir/bin/stub" <<'STUB'
#!/usr/bin/env bash
set -eu
tool=${0##*/}
echo "$tool $*" >> "$LOG"
case $tool in
    uname) echo Linux ;;
    dpkg) echo "${ARCH:-arm64}" ;;
    dpkg-deb)
        case $3 in
            Package) echo "${PACKAGE:-nagi}" ;;
            Architecture) echo "${DEB_ARCH:-arm64}" ;;
            Version) echo "${VERSION:-0.1.0}" ;;
        esac ;;
    systemctl)
        case $2 in
            show-environment) echo DISPLAY=:0 ;;
            show) echo /usr/lib/systemd/user/nagi.service ;;
            is-failed) exit 1 ;;
            is-active) [[ $4 == graphical-session.target || -e $HOME/running ]] ;;
            start) touch "$HOME/running" ;;
        esac ;;
    curl)
        while [[ $1 != -o ]]; do shift; done
        [[ $3 == https://github.com/egemengzr/nagi/releases/latest/download/* ]]
        [[ ${MISSING:-no} != yes ]] || exit 22
        if [[ $2 == *.sha256 ]]; then
            hash=$(printf good | sha256sum)
            echo "${hash%% *}  nagi-arm64.deb" > "$2"
        else
            printf '%s' "${PAYLOAD:-good}" > "$2"
        fi ;;
    sudo|firefox|sleep) ;;
    *) exit 1 ;;
esac
STUB
chmod +x "$workdir/bin/stub"
for tool in uname dpkg dpkg-query dpkg-deb curl systemctl sudo firefox sleep git; do
    ln -s stub "$workdir/bin/$tool"
done
reject() {
    : > "$LOG"
    if bash install.sh >/dev/null 2>&1; then exit 1; fi
    if grep -Eq '^sudo |^systemctl --user (disable|enable|start)' "$LOG"; then exit 1; fi
}
MISSING=yes reject
PAYLOAD=corrupt reject
ARCH=amd64 reject
DEB_ARCH=amd64 reject
PACKAGE=foreign reject
VERSION=0.1.0~ci1.1 reject
unit=$XDG_CONFIG_HOME/systemd/user/nagi.service
echo custom > "$unit"
reject
grep -qx custom "$unit"
cp tools/nagi.service "$unit"
: > "$LOG"
bash install.sh --check
if grep -Eq '^(sudo|systemctl|git) ' "$LOG"; then exit 1; fi
bash install.sh
cmp tools/nagi.service "$unit.source-backup"
grep -q '^sudo apt-get install --no-remove -y .*nagi-arm64.deb' "$LOG"
grep -qx 'systemctl --user enable nagi.service' "$LOG"
bash install.sh
[[ $(grep -cx 'systemctl --user start nagi.service' "$LOG") == 1 ]]
echo "Release installer checks passed"
