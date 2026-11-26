# Build and install Monthly Budget Planner

These packaging files are an overlay for the root of the repository. The workflows use GitHub-hosted runners, the existing React/Vite application in `app/`, the Tauri project in `src-tauri/`, and the Flet project at the root of the `python-native` branch. Native SDKs and compilers run on GitHub. You can download the results without installing Android Studio or Xcode on your own machine.

## Add the workflows and run them

1. Extract this ZIP into the root of a checkout of `main`, including the hidden `.github/` and `.packaging/` directories. Commit and push the packaging files to `main`, or merge them from a pull request. Keep the original application files and existing ignore rules.
2. Open the repository on GitHub and select **Actions**. Choose **Build Android APK**, **Build Windows executables**, or **Build macOS and Linux executables**.
3. Select **Run workflow**, choose **main**, and click **Run workflow** again. Android has an option to attempt an unsigned release APK. Windows has a **python_ref** input that defaults to `python-native`.
4. Open the completed run and download the named artifact in **Artifacts**. GitHub downloads it as an outer ZIP. Extract it before installing or running the files.

The workflows also run on relevant pushes to `main`. A push to `python-native` can be packaged by manually running the Windows workflow from `main` and selecting the desired Python ref. GitHub Actions must be enabled for the repository. See [GitHub’s manual workflow instructions](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

## Artifacts

| Workflow | GitHub artifact name | Expected contents |
| --- | --- | --- |
| Android | `monthly-budget-planner-android` | `monthly-budget-planner-debug.apk` and, when produced, `monthly-budget-planner-release-unsigned.apk`. Flavored builds retain their flavor in the name. |
| Windows, Tauri | `monthly-budget-planner-tauri-windows` | Tauri’s product- and version-based `*_x64-setup.exe` and `*_x64_*.msi`. Exact suffixes depend on the existing bundle configuration. |
| Windows, Flet | `monthly-budget-planner-python-windows` | `monthly_budget_planner_python.exe` and the Flutter/Python runtime and data files in its portable directory. |
| macOS, Tauri | `monthly-budget-planner-tauri-macos` | Tauri’s versioned `*.dmg` and a `*.app.zip` containing the matching application bundle. The architecture follows the runner. |
| Linux, Tauri | `monthly-budget-planner-tauri-linux` | Tauri’s versioned `*.AppImage` and `*.deb`. |

## Android

The runner installs Node and JDKs, runs the existing `npm run build` in `app/`, and copies the Vite output to Capacitor’s configured `app/www/` when the build emits to another directory. It runs `npx cap add android` if `app/android/` is absent, otherwise uses the existing platform. It syncs with `npx cap sync android`, verifies the synced `index.html`, and builds with Gradle’s `assembleDebug`. The optional release step uses a CI-only Gradle init script to clear the release signing configuration before `assembleRelease`. Generated platform files remain in the runner checkout.

Android requires a signed APK for installation. The debug APK uses the runner’s Gradle debug key and needs no repository secret. The unsigned release APK is an intermediate for later signing and is not installable as delivered. Debug signing keys on different hosted runners can differ, so Android can reject an in-place update to an earlier debug build. Uninstalling the earlier build can remove its local data. See [Android’s signing documentation](https://developer.android.com/studio/publish/app-signing).

To install the debug APK:

1. Extract the Android artifact and transfer `monthly-budget-planner-debug.apk` to the device.
2. Open it from the Files app or the browser that downloaded it. If prompted, open **Settings** and enable **Allow from this source** for that app. The same setting is usually under **Settings → Apps → Special app access → Install unknown apps**.
3. Return to the APK and tap **Install**. You can turn **Allow from this source** off again after installation. Device or organization policies may restrict sideloading. See [Android’s installation settings](https://support.google.com/pixelphone/answer/7391672).

## Windows

**Tauri.** Run either the NSIS `*-setup.exe` or the MSI installer, then open Monthly Budget Planner from Start. The runner builds the web app first and points the Tauri bundler at the result. The setup EXE and MSI are two installer choices for the same app.

**Flet.** Extract the entire `monthly-budget-planner-python-windows` artifact into one folder and run `monthly_budget_planner_python.exe` from that folder. Keep the DLLs and runtime data alongside it. This job uses `flet build windows` on `windows-latest`, which bundles the Flutter and Python runtimes. It reads the dependencies from the Python checkout and runs the Python tests if a `tests/` directory is present. See [Flet’s Windows packaging guide](https://flet.dev/docs/publish/windows/).

The workflow does not apply a publisher certificate. Windows may display a publisher or reputation warning for these builds.

## macOS and Linux

**macOS.** Open the DMG and move the app to Applications, or extract the supplied `.app.zip`. The archive preserves the members and permissions of the app bundle. These builds have no Developer ID certificate or notarization. macOS may restrict them according to the device’s policies.

**Linux.** Install the Debian package on a compatible Debian or Ubuntu system with `sudo apt install ./<filename>.deb`. For AppImage, make the downloaded file executable with `chmod +x ./<filename>.AppImage` and run it. The runner installs the GTK and WebKitGTK dependencies for Tauri. For a legacy Tauri v1 project, the Linux job uses an Ubuntu 22.04 build container with WebKitGTK 4.0 on the GitHub-hosted runner.

## Configuration and troubleshooting

- The build scripts assume a Capacitor configuration in `app/` with `appId: com.monthlybudget.planner`, `webDir: www`, and the default Android path `app/android/`. A checked-in Android platform needs a complete Gradle wrapper. If the platform is missing, the runner generates it with the app’s Capacitor version.
- The scripts discover the Vite build’s output directory. If a custom build script writes to an unusual directory, set the job environment variable `PACKAGING_WEB_DIR` to that directory relative to `app/`.
- The Tauri job preserves the existing product name, platform configuration, icons, and Rust crate. It writes an ignored JSON overlay under `.packaging/` for the built frontend path and bundle formats. It disables updater signing artifacts and uses no signing secrets. Native tools may still apply platform-required ad hoc signatures.
- Tauri uses the app’s existing CLI and npm script when available. If the CLI was omitted from the package manifests, the runner tries to infer its major from the locked Rust dependencies and installs that major into its ignored staging directory.
- If Android prints a warning about an unsigned release build, the debug APK can still be installed. Review the Gradle output for the release failure. If a desktop target is missing, the job fails instead of silently uploading an empty artifact.
- Generated files under `.packaging/` are ignored. If you run the Android script locally, keep any existing project-specific ignore rules for generated `app/www/` and Gradle output. Commit a generated Android platform only if you intend to maintain it.
