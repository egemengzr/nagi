#!/usr/bin/env bash
# Invoked as the Plasma user. Keep the installed release independent of rsync.
set -euo pipefail
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
unit=nagi.service
ctl() { systemctl --user "$@"; }
config=${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user
service=$config/$unit
dest=$HOME/.local/lib/nagi
marker='# Managed by Nagi autostart v1'
fail() { echo "Nagi: $*" >&2; exit 1; }

# Never replace another service or follow a link to an unrelated installation.
if [[ -L $service || ( -e $service && ! -f $service ) ]]; then
    fail "Unexpected service path: $service"
fi
if [[ -f $service && $(head -n 1 "$service") != "$marker" ]]; then
    fail "Unmanaged service: $service"
fi
case ${1:-} in
    disable)
        if [[ -f $service ]]; then ctl disable "$unit"; fi
        echo "Autostart disabled. Use Exit to desktop to close a running session."
        exit 0 ;;
    install) ;;
    *) fail "Expected install or disable" ;;
esac

binary=${2:?Missing tested executable}
template=${3:?Missing unit template}
[[ -x $binary && -f $binary && $(head -n 1 "$template") == "$marker" ]] ||
    fail "Invalid executable or service template"
ctl is-active --quiet graphical-session.target ||
    fail "Sign in to Plasma with the same user and check graphical-session.target"
# Never import the SSH forwarding display into the desktop user manager.
ctl show-environment | grep -E '^DISPLAY=.+' >/dev/null ||
    fail "Plasma has not exported an X11 display to the user manager"
if [[ ! -f $service ]] && ctl cat "$unit" >/dev/null 2>&1; then
    fail "Another unit already provides $unit"
fi
[[ ! -L $dest && ! -L $dest/nagi ]] || fail "Linked installation path"
if [[ -e $dest/nagi && ( ! -f $dest/nagi || ! -f $service ) ]]; then
    fail "Unmanaged executable: $dest/nagi"
fi
mkdir -p "$dest" "$config"
stage=$(mktemp -d "$dest/.stage.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
install -m 755 "$binary" "$stage/nagi"
install -m 644 "$template" "$stage/$unit"
# Rename on the same filesystem so a running executable is never truncated.
temp=$(mktemp "$config/.nagi.XXXXXXXX")
trap 'rm -rf "$stage"; rm -f "$temp"' EXIT
install -m 644 "$stage/$unit" "$temp"
mv -f "$temp" "$service"
mv -f "$stage/nagi" "$dest/nagi"
ctl daemon-reload
ctl enable "$unit"
if ctl is-active --quiet "$unit"; then
    echo "Already running. New build takes effect at the next launch."
else
    if ctl is-failed --quiet "$unit"; then ctl reset-failed "$unit"; fi
    ctl start "$unit"
    sleep 2
    ctl is-active --quiet "$unit" || fail "Startup failed. See journalctl --user -u nagi.service"
fi
ctl is-enabled "$unit"
ctl show "$unit" -p ActiveState -p MainPID -p NRestarts
