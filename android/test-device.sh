#!/usr/bin/env bash
# Run the storage tests with the tablet's Android libraries, using only
# disposable fixtures under the installed debug launcher's cache.
set -euo pipefail
cd "$(dirname "$0")"
sdk=${ANDROID_HOME:?Point ANDROID_HOME at the Android SDK}
api="$sdk/platforms/android-34/android.jar"
d8="$sdk/build-tools/34.0.0/d8"
pkg=it.racnative.launcher.preview
src=app/src/main/java/it/racnative/launcher
web=app/build/bundle/assets/web
for n in 1 2 3; do
    test -s "$web/options$n.json" || { echo "Build the Android web UI first" >&2; exit 1; }
done
local_dir=$(mktemp -d)
tmp=
cleanup() {
    if [[ $tmp =~ ^cache/rac-tests-[a-zA-Z0-9]+$ ]];then
        adb shell run-as "$pkg" rm -f "$tmp"/{classes.dex,options1.json,options2.json,options3.json}
        adb shell run-as "$pkg" rmdir "$tmp"
    fi
    rm -r -- "$local_dir"
}
trap cleanup EXIT
mkdir "$local_dir/classes"
javac --release 17 -cp "$api" -d "$local_dir/classes" \
    "$src"/{GameBinary,GameSettings,CardBackups}.java Test{GameBinary,GameSettings,CardBackups}.java
"$d8" --force-enable-assertions --min-api 29 --lib "$api" --output "$local_dir" "$local_dir"/classes/it/racnative/launcher/*.class
tmp=$(adb shell -T run-as "$pkg" mktemp -d cache/rac-tests-XXXXXXXX)
[[ $tmp =~ ^cache/rac-tests-[a-zA-Z0-9]+$ ]] || exit 1
for file in "$local_dir/classes.dex" "$web"/options{1,2,3}.json;do
    adb shell -T run-as "$pkg" sh -c "'cat > $tmp/${file##*/}'" < "$file"
done
adb shell run-as "$pkg" chmod 400 "$tmp/classes.dex"
for test in GameSettings CardBackups GameBinary; do
    args=
    if [[ $test = GameSettings ]];then args=.;fi
    adb shell -T run-as "$pkg" sh -c "'cd $tmp && dalvikvm -ea -Djava.io.tmpdir=\$PWD -cp classes.dex it.racnative.launcher.Test$test $args'"
    echo "$test passed"
done
