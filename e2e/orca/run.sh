#!/bin/bash
# Drives the built app with Orca, a real screen reader, and writes what Orca says. Linux only.
# It is a technical simulation: nobody hears it, and it is not a test with a blind person.
# Needs: apt-get install orca xvfb openbox at-spi2-core dbus-x11 xdotool. Usage: npm run build && bash e2e/orca/run.sh <chrome binary> [flow...]
cd "$(dirname "$0")"; HERE=$PWD; CHROME=$1; shift
[ -n "$DBUS_INSIDE" ] || exec env DBUS_INSIDE=1 dbus-run-session -- bash "$HERE/run.sh" "$CHROME" "$@"
WORK=$(mktemp -d); export DISPLAY=:77 HOME=$WORK XDG_RUNTIME_DIR=$WORK/run LANGUAGE=es LANG=es_ES.UTF-8 LC_ALL=C.UTF-8 GTK_MODULES=gail:atk-bridge ORCA_LOG=$WORK/orca.log
mkdir -p -m 700 $XDG_RUNTIME_DIR; mkdir -p $HOME/.local/share/orca
echo '{"general":{"sayAllOnLoad":false,"pageSummaryOnLoad":false,"startingProfile":["Default","default"]},"profiles":{"default":{"profile":["Default","default"],"sayAllOnLoad":false}},"pronunciations":{},"keybindings":{}}' > $HOME/.local/share/orca/user-settings.conf
trap 'kill $(jobs -p) 2>/dev/null; sleep 1; rm -rf "$WORK"' EXIT
# The Python that has Orca's libraries is the system's, which is not always the first in the path.
for p in python3 python3.12 python3.13 python3.14; do /usr/bin/$p -c 'import gi._gi' 2>/dev/null && { export PY=/usr/bin/$p; break; }; done
Xvfb :77 -screen 0 1280x900x24 >/dev/null 2>&1 & sleep 1
openbox >/dev/null 2>&1 &
/usr/libexec/at-spi-bus-launcher --launch-immediately >/dev/null 2>&1 & sleep 1
gsettings set org.gnome.desktop.interface toolkit-accessibility true 2>/dev/null
PYTHONPATH=$HERE/silent $PY $(command -v orca) --replace --debug-file=$ORCA_LOG >/dev/null 2>&1 & sleep 5
CHROME=$CHROME node walk.mjs "$ORCA_LOG" "$@"
