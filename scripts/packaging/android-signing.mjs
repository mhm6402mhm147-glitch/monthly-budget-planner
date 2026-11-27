// Adds the MHM release signing config to the GENERATED Capacitor Android
// project (app/android/app/build.gradle), which ships with no signing
// config at all. The checked-in root android/ project already has this
// block, but CI builds the generated app/android project (android.sh runs
// `cap add android` when app/android is missing), so without this step
// Gradle always built an UNSIGNED release APK and apksigner verify failed
// with "Missing META-INF/MANIFEST.MF" (run #8, 2026-11-27).
//
// Idempotent: exits quietly when the config is already present.
// Fails loudly when the expected anchors are not found, so a Capacitor
// template change breaks the build visibly instead of silently unsigned.
// Usage: node android-signing.mjs <path to app/build.gradle>
import { readFileSync, writeFileSync } from 'node:fs'

const file = process.argv[2]
if (!file) {
  console.error('Usage: node android-signing.mjs <app/build.gradle>')
  process.exit(1)
}
let text = readFileSync(file, 'utf8')
if (text.includes('MHM_STORE_FILE')) {
  console.log('Release signing config already present in', file)
  process.exit(0)
}

const signingBlock = `
    signingConfigs {
        release {
            // Release signing, configured only when the MHM keystore
            // properties are supplied (CI secrets). Without them the
            // release build stays unsigned.
            if (project.hasProperty('MHM_STORE_FILE')) {
                storeFile file(project.property('MHM_STORE_FILE'))
                storePassword project.property('MHM_STORE_PASSWORD')
                keyAlias project.property('MHM_KEY_ALIAS')
                keyPassword project.property('MHM_KEY_PASSWORD')
            }
        }
    }
`

if (!/^android \{\r?$/m.test(text)) {
  throw new Error('Could not find "android {" block in ' + file)
}
text = text.replace(/^android \{\r?$/m, 'android {' + signingBlock)

const minify = text.match(/^(\s*)minifyEnabled\s*=?\s*false\r?$/m)
if (!minify) {
  throw new Error('Could not find "minifyEnabled false" in ' + file)
}
const indent = minify[1]
text = text.replace(
  /^(\s*)minifyEnabled\s*=?\s*false\r?$/m,
  (m) =>
    m +
    `\n${indent}if (project.hasProperty('MHM_STORE_FILE')) {\n${indent}    signingConfig signingConfigs.release\n${indent}}`,
)

writeFileSync(file, text)
console.log('Added MHM release signing config to', file)
