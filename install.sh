#!/bin/sh
# Installs the RAC Native Launcher for this user, on Linux (x86_64): no sudo, nothing outside your home.
#   curl -fsSL https://raw.githubusercontent.com/RAC-Native/rac-native-launcher/main/install.sh | sh
# (without curl: wget -qO- <the same address> | sh)
# Run it again to update or repair. To remove the launcher (your games, saves and settings stay where they are):
#   curl -fsSL https://raw.githubusercontent.com/RAC-Native/rac-native-launcher/main/install.sh | sh -s -- --uninstall
# What it writes:
#   ~/.local/share/rac-native-launcher/RAC-Native-Launcher.AppImage   the launcher (it updates itself from there)
#   ~/.local/share/applications/rac-native-launcher.desktop           the menu entry
#   ~/.local/share/icons/hicolor/512x512/apps/rac-native-launcher.png the icon
#   ~/.local/bin/rac-native-launcher                                  a link, to start it from a terminal
# The download comes from the newest release on GitHub (pre-releases included), over HTTPS, and is checked against
# the SHA-256 GitHub gives for it before it replaces anything.
set -eu

REPO=RAC-Native/rac-native-launcher
API=${RAC_LAUNCHER_API:-https://api.github.com/repos/$REPO/releases}
# (HTTPS only; RAC_LAUNCHER_API, another releases list, is for testing the script)
HTTPS="--proto =https"; [ -z "${RAC_LAUNCHER_API:-}" ] || HTTPS=""
DATA=${XDG_DATA_HOME:-$HOME/.local/share}
DIR=$DATA/rac-native-launcher
APP=$DIR/RAC-Native-Launcher.AppImage
DESKTOP=$DATA/applications/rac-native-launcher.desktop
ICON=$DATA/icons/hicolor/512x512/apps/rac-native-launcher.png
BIN=$HOME/.local/bin/rac-native-launcher

say() { printf '%s\n' "$*"; }
die() { printf 'Error: %s\n' "$*" >&2; exit 1; }

if [ "${1:-}" = "--uninstall" ]; then
    rm -f "$APP" "$DESKTOP" "$ICON"
    [ -L "$BIN" ] && rm -f "$BIN"
    rmdir "$DIR" 2>/dev/null || true
    say "The launcher is removed. Your games (~/RAC-Native), saves and settings are untouched."
    exit 0
fi
[ $# -eq 0 ] || die "unknown option $1 (the only one is --uninstall)"

[ "$(uname -s)" = Linux ] || die "this script is for Linux; on Windows use install.ps1"
[ "$(uname -m)" = x86_64 ] || die "the launcher is built for x86_64 PCs only (this one is $(uname -m))"
# (curl, or wget where curl is not installed)
if command -v curl >/dev/null; then
    get() { curl -fsSL $HTTPS -H 'Accept: application/vnd.github+json' "$1"; }
    download() { curl -fL $HTTPS --retry 3 --progress-bar -o "$2" "$1"; }
elif command -v wget >/dev/null; then
    get() { wget -qO- --header='Accept: application/vnd.github+json' "$1"; }
    download() { wget -q --show-progress -O "$2" "$1"; }
else
    die "curl or wget is needed (Debian / Ubuntu: sudo apt install curl)"
fi
command -v sha256sum >/dev/null || die "sha256sum is missing (it comes with coreutils)"
command -v python3 >/dev/null || die "python3 is missing (Debian / Ubuntu: sudo apt install python3)"

say "Looking for the newest release..."
# the newest release that is not a draft: its tag, and the Linux AppImage's address and SHA-256
INFO=$(get "$API?per_page=10") || die "could not reach GitHub ($API)"
set -- $(printf '%s' "$INFO" | python3 -c '
import json, sys
for r in json.load(sys.stdin):
    if r.get("draft"): continue
    for a in r.get("assets", []):
        if a["name"].endswith("-linux.AppImage") and (a.get("digest") or "").startswith("sha256:"):
            print(r["tag_name"], a["browser_download_url"], a["digest"][7:]); sys.exit()
') || true
[ $# -eq 3 ] || die "no release with a Linux AppImage and its checksum was found"
TAG=$1 URL=$2 SUM=$3

if [ -x "$APP" ] && printf '%s  %s\n' "$SUM" "$APP" | sha256sum -c --status 2>/dev/null; then
    say "The launcher $TAG is already installed: checking the menu entry."
else
    mkdir -p "$DIR"
    PART=$DIR/.download.part
    trap 'rm -f "$PART"' EXIT INT TERM
    say "Downloading the launcher $TAG..."
    download "$URL" "$PART" || die "the download stopped: run this again"
    printf '%s  %s\n' "$SUM" "$PART" | sha256sum -c --status || die "the download does not match its checksum: run this again"
    chmod +x "$PART"
    mv -f "$PART" "$APP"   # (the same folder: the old launcher is replaced in one step, never left half written)
    trap - EXIT INT TERM
fi

# the AppImage mounts itself with FUSE (its runtime is static: /dev/fuse and fusermount are all it needs); without them it
# unpacks itself at each start instead, which works too, a little slower
RUN=$APP
if [ ! -e /dev/fuse ] || ! { command -v fusermount3 || command -v fusermount; } >/dev/null; then
    RUN="env APPIMAGE_EXTRACT_AND_RUN=1 $APP"
    say "Note: FUSE is not available, so the launcher will start a little slower."
    say "      To fix that: sudo apt install fuse3 (Debian / Ubuntu), fuse3 (Fedora, Arch); then run this again."
fi

# the icon, from inside the AppImage
TMP=$(mktemp -d)
# (.DirIcon is a link to the icon inside the image: the file it names is unpacked too)
(cd "$TMP" && "$APP" --appimage-extract .DirIcon >/dev/null 2>&1 &&
    "$APP" --appimage-extract "$(readlink squashfs-root/.DirIcon)" >/dev/null 2>&1) || true
if [ -s "$TMP/squashfs-root/.DirIcon" ]; then
    mkdir -p "$(dirname "$ICON")"
    cp -L "$TMP/squashfs-root/.DirIcon" "$ICON"
fi
rm -rf "$TMP"

mkdir -p "$(dirname "$DESKTOP")"
cat > "$DESKTOP" <<EOF
[Desktop Entry]
Type=Application
Name=RAC Native Launcher
Comment=Install, update and play the native Ratchet & Clank ports
Exec=$RUN %U
Icon=$ICON
Terminal=false
Categories=Game;
EOF
command -v update-desktop-database >/dev/null && update-desktop-database "$DATA/applications" 2>/dev/null || true

mkdir -p "$(dirname "$BIN")"
ln -sf "$APP" "$BIN"

say "Done: RAC Native Launcher $TAG is in your applications menu."
case ":$PATH:" in *":$HOME/.local/bin:"*) say "From a terminal: rac-native-launcher" ;; esac
