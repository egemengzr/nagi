#!/usr/bin/env bash
# Offline contract checks. Never contact GitHub, touch a real service or run apt.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
export HOME="$root/home" XDG_CACHE_HOME="$root/user cache" PATH="$root/bin:$PATH"
export LOG="$root/actions"
mkdir -p "$HOME" "$root/bin"
cat > "$root/bin/stub" <<'STUB'
#!/usr/bin/env bash
set -eu
tool=${0##*/}
echo "$tool $*" >> "$LOG"
case $tool in
    uname) echo Linux ;;
    dpkg-query)
        [[ ${MISSING:-} != "$3" ]] || exit 1
        echo 'install ok installed' ;;
    systemctl)
        [[ ${SESSION:-yes} == yes ]] || exit 1
        if [[ $2 == show-environment ]]; then echo DISPLAY=:1; fi ;;
    git)
        if [[ $1 == clone ]]; then
            dest=${!#}
            mkdir -p "$dest/tools"
            if [[ ${EMPTY:-no} == no ]]; then
                touch "$dest/CMakeLists.txt" "$dest/tools/nagi.service"
                echo 'echo deployed >> "$LOG"' > "$dest/tools/autostart.sh"
            fi
        else echo 1234567; fi ;;
    ctest) exit "${RESULT:-0}" ;;
    sudo|cmake|firefox) ;;
    *) exit 1 ;;
esac
STUB
chmod +x "$root/bin/stub"
for tool in uname dpkg-query systemctl git ctest sudo cmake firefox; do
    ln -s stub "$root/bin/$tool"
done
reject() {
    : > "$LOG"
    if bash install.sh "$@" >/dev/null 2>&1; then echo "Unexpected success"; exit 1; fi
    if grep -qx deployed "$LOG"; then exit 1; fi
}
reject --ref --upload-pack
reject --ref
SESSION=no reject --ref main
EMPTY=yes reject --ref main
RESULT=8 reject --ref main
MISSING=cmake reject --ref main --no-deps
: > "$LOG"
bash install.sh --check --ref feature/application-bootstrap
grep -q -- '--branch feature/application-bootstrap' "$LOG"
if grep -Eq '^(sudo|systemctl|deployed)' "$LOG"; then exit 1; fi
: > "$LOG"
MISSING=cmake bash install.sh --ref main
grep -q -- '--branch main' "$LOG"
grep -qx 'sudo apt-get install --no-remove -y cmake' "$LOG"
grep -qx deployed "$LOG"
[[ -z $(find "$XDG_CACHE_HOME/nagi-installer" -mindepth 1 -print -quit) ]]
echo "Installer checks passed"
