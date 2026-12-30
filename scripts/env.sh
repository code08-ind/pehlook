# The Android tools live beside the projects, on the same drive, and are shared with them.
# Load this before using them: source scripts/env.sh
TOOLS="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/../../.." && pwd)"
export JAVA_HOME="$TOOLS/tools/jdk-17/Contents/Home"
export ANDROID_HOME="$TOOLS/Android/sdk"
export ANDROID_USER_HOME="$TOOLS/Android/android-home"
export ANDROID_EMULATOR_HOME="$TOOLS/Android/android-home"
export ANDROID_AVD_HOME="$TOOLS/Android/avd"
export GRADLE_USER_HOME="$TOOLS/Android/gradle"
export JAVA_TOOL_OPTIONS="-Duser.home='$TOOLS/Android/tool-home'"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
mkdir -p "$TOOLS/Android/tool-home" "$TOOLS/Android/tmp"

# These two write to the home folder, so they get one on this drive.
adb() { HOME="$TOOLS/Android/tool-home" command adb "$@"; }
emulator() {
  TMPDIR="$TOOLS/Android/tmp" ANDROID_TMP="$TOOLS/Android/tmp" HOME="$TOOLS/Android/tool-home" \
    command emulator "$@"
}
