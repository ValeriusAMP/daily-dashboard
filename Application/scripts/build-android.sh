#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK}"
: "${JAVA_HOME:?Set JAVA_HOME to JDK 17 or later}"
: "${DASHBOARD_KEYSTORE:?Set the path to the Android signing keystore}"
: "${DASHBOARD_KEYPASS_FILE:?Set the path to a file containing the keystore password}"
export PATH="$JAVA_HOME/bin:$PATH"
bt="$ANDROID_HOME/build-tools/35.0.0"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
out="$PWD/.runtime/android"
mkdir -p "$out"
work=$(mktemp -d "${TMPDIR:-$out}/daily-dashboard-android.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/classes" "$work/dex" "$work/assets/web" "$work/res/drawable" "$out"
npm run build -- --mode tablet
node scripts/build-android-bridge.mjs
node scripts/check-android-startup.cjs
node scripts/check-android-bridge.mjs
node scripts/third-party-notices.cjs
cp -R dist/. "$work/assets/web/"
cp THIRD-PARTY-NOTICES.txt "$work/assets/"
cp electron/icon.png "$work/res/drawable/dashboard.png"
"$bt/aapt2" compile --dir "$work/res" -o "$work/resources.zip"
"$bt/aapt2" link --manifest android/Manifest.xml -I "$platform" -A "$work/assets" -o "$work/base.apk" "$work/resources.zip"
mapfile -d '' sources < <(find android/src -name '*.java' -print0)
javac --release 8 -classpath "$platform" -d "$work/classes" "${sources[@]}"
mapfile -d '' classes < <(find "$work/classes" -name '*.class' -print0)
"$bt/d8" --min-api 29 --lib "$platform" --output "$work/dex" "${classes[@]}"
python -c 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1],"a",compression=zipfile.ZIP_DEFLATED); z.write(sys.argv[2],"classes.dex"); z.close()' "$work/base.apk" "$work/dex/classes.dex"
"$bt/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"
version=$(node -p 'require("fs").readFileSync("android/Manifest.xml","utf8").match(/android:versionName="([^"]+)"/)[1]')
apk="$out/VC-Daily-Dashboard-$version-Android-tablet.apk"
"$bt/apksigner" sign --ks "$DASHBOARD_KEYSTORE" --ks-key-alias dashboard --ks-pass "file:$DASHBOARD_KEYPASS_FILE" --out "$apk" "$work/aligned.apk"
"$bt/apksigner" verify --verbose --print-certs "$apk"
"$bt/zipalign" -c 4 "$apk"
"$bt/aapt2" dump badging "$apk" | awk '/^package:|^sdkVersion:|^targetSdkVersion:|^launchable-activity:/'
(cd "$out"; sha256sum "$(basename "$apk")" > SHA256SUMS-Android.txt)
printf 'Built %s\n' "$apk"
