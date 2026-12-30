#!/usr/bin/env bash
# Builds the app if its native parts changed, starts Pehlook's own virtual phone, and installs the app on it.
# Add --build-only to stop after the build, or --rebuild to build even if nothing changed. Run `pnpm dev` first, so the app can load its code.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/env.sh

apk=apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk
# Screens load from `pnpm dev`, so the app package changes only when something native does.
stamp=apps/mobile/android/app/build/pehlook-native.sha
native=$(node scripts/native-fingerprint.mjs)
if [ "${1:-}" != --rebuild ] && [ -f "$apk" ] && [ "$(cat "$stamp" 2>/dev/null)" = "$native" ]; then
  echo "Nothing native changed, so the last build is used."
else
  rm -f "$stamp"
  (cd apps/mobile && CI=1 pnpm exec expo prebuild --platform android --no-install)
  (cd apps/mobile/android && ./gradlew --console=plain -q assembleDebug --max-workers=4 -PreactNativeArchitectures=arm64-v8a)
  echo "$native" >"$stamp"
fi
[ "${1:-}" = --build-only ] && exit

phone=emulator-5580
avd="$ANDROID_AVD_HOME/pehlook"
if [ ! -d "$avd.avd" ]; then
  mkdir -p "$avd.avd"
  printf 'avd.ini.encoding=UTF-8\npath=%s\ntarget=android-36\n' "$avd.avd" >"$avd.ini"
  cat >"$avd.avd/config.ini" <<'INI'
AvdId = pehlook
avd.ini.displayname = Pehlook
abi.type = arm64-v8a
hw.cpu.arch = arm64
hw.cpu.ncore = 4
hw.ramSize = 3072
disk.dataPartition.size = 6442450944
hw.lcd.width = 1080
hw.lcd.height = 2400
hw.lcd.density = 420
hw.keyboard = yes
hw.gpu.enabled = yes
hw.gpu.mode = auto
image.sysdir.1 = system-images/android-36/google_apis/arm64-v8a/
tag.id = google_apis
target = android-36
INI
fi

if ! adb -s "$phone" get-state >/dev/null 2>&1; then
  emulator -avd pehlook -port 5580 -no-audio -no-boot-anim >"$TOOLS/Android/tmp/pehlook.log" 2>&1 &
  adb -s "$phone" wait-for-device
fi
for _ in $(seq 180); do
  [ "$(adb -s "$phone" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break
  sleep 1
done

adb -s "$phone" install -r "$apk"
for port in 8081 58321; do adb -s "$phone" reverse "tcp:$port" "tcp:$port" >/dev/null; done
adb -s "$phone" shell monkey -p com.roznio.pehlook -c android.intent.category.LAUNCHER 1 >/dev/null
echo "Pehlook is open on $phone. To close the phone: adb -s $phone emu kill"
