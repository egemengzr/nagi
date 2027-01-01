#!/usr/bin/env bash
# Exercise deployment without changing the developer's actual login settings.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
export HOME="$root/home" XDG_CONFIG_HOME="$root/config" PATH="$root/bin:$PATH"
mkdir -p "$HOME" "$root/bin"
cat > "$root/bin/systemctl" <<'STUB'
#!/usr/bin/env bash
set -eu
[[ $1 == --user ]]
shift
echo "$*" >> "$HOME/calls"
case $1 in
    is-active)
        if [[ $3 == graphical-session.target ]]; then [[ ! -f $HOME/no-session ]]
        else [[ -f $HOME/running ]]; fi ;;
    show-environment) echo 'DISPLAY=:1' ;;
    cat|is-failed) exit 1 ;;
    start) touch "$HOME/running" ;;
    daemon-reload|enable|disable|reset-failed|is-enabled|show) ;;
    *) exit 1 ;;
esac
STUB
chmod +x "$root/bin/systemctl"
printf '#!/bin/sh\nexit 0\n' > "$root/app"
chmod +x "$root/app"
deploy() { bash tools/autostart.sh install "$root/app" tools/nagi.service; }
unit="$XDG_CONFIG_HOME/systemd/user/nagi.service"
binary="$HOME/.local/lib/nagi/nagi"
touch "$HOME/no-session"
if deploy 2>/dev/null; then exit 1; fi
[[ ! -e $unit ]]
rm "$HOME/no-session"
deploy
cmp "$binary" "$root/app"
cmp "$unit" tools/nagi.service
grep -qx 'enable nagi.service' "$HOME/calls"
echo '# update' >> "$root/app"
deploy
cmp "$binary" "$root/app"
[[ $(grep -cx 'start nagi.service' "$HOME/calls") == 1 ]]
bash tools/autostart.sh disable
grep -qx 'disable nagi.service' "$HOME/calls"
echo 'foreign' > "$unit"
if deploy 2>/dev/null; then exit 1; fi
grep -qx foreign "$unit"
echo 'Autostart deployment checks passed'
