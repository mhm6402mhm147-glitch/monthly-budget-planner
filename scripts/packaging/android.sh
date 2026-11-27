#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$root/app"
resolve_package_version() {
  node -p "require('$1/package.json').version"
}

if ! resolve_package_version @capacitor/core >/dev/null 2>&1; then
  npm install --no-save --package-lock=false '@capacitor/core@^7.4.0'
fi
core_version="$(resolve_package_version @capacitor/core)"
missing=()
if ! resolve_package_version @capacitor/cli >/dev/null 2>&1; then
  missing+=("@capacitor/cli@$core_version")
fi
if ! resolve_package_version @capacitor/android >/dev/null 2>&1; then
  missing+=("@capacitor/android@$core_version")
fi
if (( ${#missing[@]} )); then
  npm install --no-save --package-lock=false "${missing[@]}"
fi

npm run build
node "$root/scripts/packaging/android-web.mjs"
if [[ ! -d android ]]; then
  npx --no-install cap add android
fi
if [[ ! -f android/gradlew || ! -f android/gradle/wrapper/gradle-wrapper.properties || ! -f android/gradle/wrapper/gradle-wrapper.jar ]]; then
  echo '::error::app/android exists but lacks the complete Gradle wrapper. Restore it or regenerate the Android project in a CI checkout.'
  exit 1
fi
npx --no-install cap sync android
test -f android/app/src/main/assets/public/index.html
# The generated app/android project ships with no release signing config
# (the checked-in root android/ is not what CI builds), so inject the MHM
# signing config into it. Without this, Gradle builds an unsigned release
# APK and apksigner verify fails with "Missing META-INF/MANIFEST.MF".
node "$root/scripts/packaging/android-signing.mjs" android/app/build.gradle

cd android
wrapper_version="$(sed -nE 's@.*gradle-([0-9]+\.[0-9]+)(\.[0-9]+)?-(bin|all)\.zip.*@\1@p' gradle/wrapper/gradle-wrapper.properties | head -n 1)"
if [[ -n "$wrapper_version" && "$(printf '%s\n' "$wrapper_version" 8.5 | sort -V | head -n 1)" != 8.5 ]]; then
  export JAVA_HOME="${JAVA_HOME_17_X64:?Java 17 is required for this Gradle wrapper}"
else
  export JAVA_HOME="${JAVA_HOME_21_X64:?Java 21 is required for this Gradle wrapper}"
fi
export PATH="$JAVA_HOME/bin:$PATH"
sdk_root="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
sdkmanager="$sdk_root/cmdline-tools/latest/bin/sdkmanager"
[[ -x "$sdkmanager" ]] || sdkmanager="$(command -v sdkmanager)"
# Accept SDK licenses on the ephemeral runner. Gradle can then resolve additional SDK components.
"$sdkmanager" --licenses < <(yes) >/dev/null
compile_sdk="$(sed -nE 's/.*compileSdk(Version)?[[:space:]=]+([0-9]+).*/\2/p' variables.gradle app/build.gradle app/build.gradle.kts 2>/dev/null | sort -n | tail -n 1 || true)"
if [[ -n "$compile_sdk" ]]; then
  "$sdkmanager" "platforms;android-$compile_sdk"
fi

out="$root/.packaging/artifacts/android"
mkdir -p "$out"
signer="$(find "$sdk_root/build-tools" -type f -name apksigner | sort -V | tail -n 1)"
if [[ -z "$signer" ]]; then
  "$sdkmanager" 'build-tools;35.0.0'
  signer="$sdk_root/build-tools/35.0.0/apksigner"
fi

bash ./gradlew --no-daemon :app:assembleDebug
debug_count=0
while IFS= read -r -d '' apk; do
  "$signer" verify "$apk"
  name="$(basename "$apk")"
  cp "$apk" "$out/monthly-budget-planner-${name#app-}"
  debug_count=$((debug_count + 1))
done < <(find app/build/outputs/apk -type f -name '*debug*.apk' -print0)
if (( debug_count == 0 )); then
  echo '::error::Gradle finished without a debug APK.'
  exit 1
fi

if [[ -n "${ANDROID_KEYSTORE_BASE64:-}" ]]; then
  echo 'Signing the release APK with the MHM keystore.'
  keystore_file="$root/.packaging/release.keystore"
  printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 -d > "$keystore_file"
  if [[ ! -s "$keystore_file" ]]; then
    echo '::error::Decoded keystore is empty — check the ANDROID_KEYSTORE_BASE64 secret.'
    exit 1
  fi
  cat >> gradle.properties <<EOF
MHM_STORE_FILE=$keystore_file
MHM_STORE_PASSWORD=$ANDROID_KEYSTORE_PASSWORD
MHM_KEY_ALIAS=mhm
MHM_KEY_PASSWORD=$ANDROID_KEY_PASSWORD
EOF
  bash ./gradlew --no-daemon :app:assembleRelease
  signed_count=0
  while IFS= read -r -d '' apk; do
    # Strict check: an unsigned APK must fail here with a clear diagnosis,
    # never slip through as an artifact.
    if ! "$signer" verify "$apk" >"$root/.packaging/verify.log" 2>&1; then
      echo "::error::Release APK failed signature verification: $apk"
      cat "$root/.packaging/verify.log"
      echo 'META-INF contents:'
      unzip -Z1 "$apk" | grep '^META-INF/' || echo '(no META-INF entries — APK is unsigned)'
      exit 1
    fi
    name="$(basename "$apk")"
    cp "$apk" "$out/monthly-budget-planner-${name#app-}"
    signed_count=$((signed_count + 1))
  done < <(find app/build/outputs/apk -type f -name '*release*.apk' -print0)
  if (( signed_count == 0 )); then
    echo '::error::Keystore was provided but no signed release APK was produced.'
    exit 1
  fi
  echo "Signed release APK ready ($signed_count file(s))."
elif [[ "${BUILD_UNSIGNED_RELEASE:-true}" == true ]]; then
  if bash ./gradlew --no-daemon --init-script "$root/scripts/packaging/android-unsigned.init.gradle" :app:assembleRelease; then
    release_count=0
    while IFS= read -r -d '' apk; do
      if "$signer" verify "$apk" >/dev/null 2>&1; then
        echo "::warning::Skipping signed release candidate $apk"
        continue
      fi
      # The init script disables Android signing, and zip integrity/manifest checks reject corrupt outputs.
      if ! unzip -tq "$apk" >/dev/null ||
        ! unzip -Z1 "$apk" | awk '$0 == "AndroidManifest.xml" { found=1 } END { exit !found }'; then
        echo "::warning::Skipping invalid release candidate $apk"
        continue
      fi
      name="$(basename "$apk")"
      name="${name#app-}"
      name="${name%-unsigned.apk}"
      name="${name%.apk}"
      cp "$apk" "$out/monthly-budget-planner-$name-unsigned.apk"
      release_count=$((release_count + 1))
    done < <(find app/build/outputs/apk -type f -name '*release*.apk' -print0)
    if (( release_count == 0 )); then
      echo '::warning::No unsigned release APK was generated. The debug APK is available.'
    fi
  else
    echo '::warning::Optional unsigned release build failed. The debug APK is available.'
  fi
fi
