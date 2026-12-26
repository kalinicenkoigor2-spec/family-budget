#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK}"
: "${ECJ_JAR:?Set ECJ_JAR to Eclipse ECJ 3.40.0}"
TOOLS="${ANDROID_BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.1}"
PLATFORM="${ANDROID_PLATFORM_JAR:-$ANDROID_HOME/platforms/android-35/android.jar}"
BASE="$PWD/app/src/main"
mkdir -p build dist
OUT="$(mktemp -d "$PWD/build/pack.XXXXXXXX")"
trap 'rm -rf "$OUT"' EXIT
mkdir -p "$OUT/classes" "$OUT/dex"
export LC_ALL=C.UTF-8 TZ=Etc/GMT-2
"$TOOLS/aapt2" compile --dir "$BASE/res" -o "$OUT/res.zip"
"$TOOLS/aapt2" link -I "$PLATFORM" --manifest "$BASE/AndroidManifest.xml" -A "$BASE/assets" -R "$OUT/res.zip" -o "$OUT/unsigned.apk"
mapfile -d '' src < <(find "$BASE/java" -name '*.java' -print0 | sort -z)
java -jar "$ECJ_JAR" -nowarn -1.8 -bootclasspath "$PLATFORM:$TOOLS/core-lambda-stubs.jar" -d "$OUT/classes" "${src[@]}"
mapfile -d '' classes < <(find "$OUT/classes" -name '*.class' -print0 | sort -z)
"$TOOLS/d8" --release --lib "$PLATFORM" --min-api 26 --output "$OUT/dex" "${classes[@]}"
# Reproduce the original 1.2.16 archive timestamp (legacy release).
# The ZIP entry metadata is normalized below for different build-host UIDs.
find "$OUT/dex" -name '*.dex' -exec chmod 644 {} +
find "$OUT/dex" -name '*.dex' -exec touch -d @1798298337 {} +
(cd "$OUT/dex"; zip -q -0 "$OUT/unsigned.apk" *.dex)
"$TOOLS/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
python3 "$PWD/normalize-legacy-zip.py" "$OUT/aligned.apk" "$PWD/dist/FamilyBudget-unsigned.apk"
"$TOOLS/zipalign" -c -p 4 "$PWD/dist/FamilyBudget-unsigned.apk"
sha256sum dist/FamilyBudget-unsigned.apk
