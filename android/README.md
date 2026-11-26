# Android — Monthly Budget Planner

Capacitor Android wrapper. The app itself is `www/index.html` — this
folder is only the native shell that loads it in a WebView.

## To build (needs Android Studio + Android SDK)

```bash
npm install
npx cap add android   # only the first time, if this skeleton is replaced by the generated project
npx cap sync android
npx cap open android
```

Then run on a device or emulator from Android Studio. The app id is
`com.monthlybudget.planner`. The generated `android/app/build/` output
and Gradle caches are git-ignored; they are created locally by the build.
