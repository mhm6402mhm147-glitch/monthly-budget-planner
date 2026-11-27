# Monthly Budget Planner — Executable Releases

**Status: builds are READY to run, but no executables have been produced yet.**
The packaging files are in place and validated. The three GitHub Actions
workflows still need to be added to the repository (see "Blocked" below) —
once they are, GitHub builds the APK / EXE / DMG / AppImage automatically.

## What is ready

- **App (TypeScript/React, `main` branch):** fully tested — round-3 brutal
  testing green (failure harness 102/102, brutal 109/109, brutal-3 70/70).
  `npm run build` passes in `app/`.
- **Python native (Flet, `python-native` branch):** fully tested — pytest
  272 passed / 0 failed.
- **Packaging scripts (on `main`, commit `e1b56819`):**
  `scripts/packaging/` (Android, Tauri, Flet-Windows helpers),
  `BUILD.md` (full install instructions), `.packaging/.gitignore`.
- **Fixes applied while preparing the build:**
  - Added `app/capacitor.config.ts` (the Capacitor config only existed at
    the repo root; the Android build runs inside `app/`).
  - Added `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`
    `^7.4.0` to `app/package.json` devDependencies (and regenerated
    `app/package-lock.json`), so `cap add android` / `cap sync` work.
  - `scripts/packaging/android.sh`: a missing `@capacitor/core` is now
    installed instead of failing the build.
  - Repaired the `app/` tree on `main`: the round-2/round-3 test-fix pushes
    had landed at repo-root `src/` / `tests/` instead of `app/src/` /
    `app/tests/`, so `main`'s `app/` was still the unhardened round-1 code
    (including the inverted-delete data-loss bug). All fixed files are now
    at their correct `app/...` paths (verified: `sanitizeTransaction` and
    `ErrorBoundary` present).

## Blocked — needs Muhammad (or the main agent with browser access)

1. **Workflow files cannot be pushed by the API.** The connected GitHub
   App returns `403 Resource not accessible by integration` for any file
   under `.github/workflows/` (it lacks the Workflows permission — verified
   with both `push_files` and `create_or_update_file`). The three files
   below must be added through the GitHub website (repo → Add file →
   Upload files, or create each file in the web editor), in
   `.github/workflows/` on `main`:
   - `build-android.yml` — Build Android APK
   - `build-windows.yml` — Build Windows executables (Tauri + Flet)
   - `build-macos-linux.yml` — Build macOS and Linux executables
   Local copies are in this checkout at `.github/workflows/`.
   **Adding them triggers all three workflows automatically** (each has a
   `push` trigger covering its paths), so no manual "Run workflow" click
   is needed — but they can also be run manually from the Actions tab.
2. **20 stray files at the repo root still need deleting.** They are the
   misplaced copies from the earlier wrong-path pushes (`src/...` and
   `tests/...` at root; correct copies now live under `app/`). 3 of 23
   were deleted (`src/App.tsx`, `src/components/BillsTracker.tsx`,
   `src/components/CategoryBudgets.tsx`). The rest still need approval —
   the delete approval cards timed out while Muhammad was asleep:
   `src/components/Analytics.tsx`, `src/components/DebtPayoff.tsx`,
   `src/components/ErrorBoundary.tsx`, `src/components/MealGrocery.tsx`,
   `src/components/NetWorth.tsx`, `src/components/SavingsGoals.tsx`,
   `src/components/Subscriptions.tsx`, `src/components/Transactions.tsx`,
   `src/data/currencies.ts`, `src/i18n/translations.ts`, `src/main.tsx`,
   `src/state/rates.tsx`, `src/state/store.tsx`,
   `src/utils/calculations.ts`, `src/utils/exportCsv.ts`,
   `src/utils/format.ts`, `src/utils/validation.ts`,
   `tests/brutal-tests.ts`, `tests/brutal3-tests.ts`,
   `tests/failure-tests.ts`.
   They do not affect the builds (workflows only use `app/` and
   `src-tauri/`), but they pollute the repo and should be removed.
3. **No workflow runs have happened yet, so no artifacts exist.**
   There is nothing to download into `releases/` until the workflows are
   added and run. Run monitoring and artifact download need the GitHub
   Actions API or the browser — neither is available to the background
   agent that prepared this file.

## Expected artifacts (once the workflows run)

| Workflow | GitHub artifact name | Expected contents |
| --- | --- | --- |
| Android | `monthly-budget-planner-android` | `monthly-budget-planner-debug.apk` (installable) and, when produced, `monthly-budget-planner-release-unsigned.apk` (not installable until signed) |
| Windows, Tauri | `monthly-budget-planner-tauri-windows` | `*_x64-setup.exe` (NSIS) and `*_x64_*.msi` |
| Windows, Flet | `monthly-budget-planner-python-windows` | `monthly_budget_planner_python.exe` + runtime DLLs/data (portable folder — keep together) |
| macOS, Tauri | `monthly-budget-planner-tauri-macos` | versioned `*.dmg` and `*.app.zip` |
| Linux, Tauri | `monthly-budget-planner-tauri-linux` | versioned `*.AppImage` and `*.deb` |

Downloaded artifacts will be placed in `releases/` in this checkout.

## Install instructions (summary — see BUILD.md for detail)

- **Android (debug APK):** transfer the APK to the phone, open it, allow
  "Install unknown apps" for that source if asked, tap Install.
- **Windows (Tauri):** run the `*-setup.exe` or the MSI, then open
  Monthly Budget Planner from Start.
- **Windows (Flet):** extract the whole artifact folder and run
  `monthly_budget_planner_python.exe` from inside it — keep the DLLs
  alongside it.
- **macOS:** open the DMG and drag the app to Applications (no Developer
  ID / notarization — macOS may warn).
- **Linux:** `sudo apt install ./<file>.deb`, or `chmod +x <file>.AppImage`
  and run it.

## Commits

- `e1b56819` — Repair app tree on main + packaging scripts (50 files)
- `a06c2001` — Delete misplaced `src/App.tsx` (plus `BillsTracker.tsx`
  and `CategoryBudgets.tsx` removed in later cleanup commits)

## Fix round — 2026-11-27 (ChatGPT, details-only)

First Actions run (commit 1e6b671, 08:51 PKT): Android APK SUCCEEDED (debug APK, 4.6 MB). Windows + macOS/Linux Tauri jobs FAILED on `tauri.conf.json` bundle `description` (invalid in Tauri v2) and `vite.resolveConfig is not a function`. Windows Python job FAILED: 11 tests failed, 263 passed.

ChatGPT (details only, no file contents given) delivered a revised Desktop Build Fixes ZIP. Applied and verified locally:
- `scripts/packaging/fix-tauri-config.mjs` (new) migrates bundle.description to a supported v2 field and sets frontendDist to the resolved Vite output (`../app/dist`); run locally, config generated clean.
- `scripts/packaging/tauri-web-output.mjs` (new) resolves Vite output via Vite 5's ESM entry (fixes the resolveConfig error).
- `scripts/packaging/tauri.mjs` (revised) invokes the npm-installed @tauri-apps/cli v2 directly, runs fix-tauri-config.mjs first.
- `app/package.json`: added `"build:web": "npm run build"` — ChatGPT's scripts require it and it did not exist. Verified `npm run build` passes (55 modules, dist/index.html exists).
- One data note: the long bundle description text was dropped by the migration (shortDescription already existed, longDescription was an empty string, not null) — cosmetic only.
- Workflows updated in this ZIP (remove the separate Vite verify step, drop Tauri v1 legacy path) — workflow files cannot be pushed via the API and must be uploaded via the GitHub website.
- Windows Python: NOT fixed. ChatGPT could not see the private test suite (details-only basis). It added only a standalone diagnostics file `python-native/tests/test_sqlite_platform_primitives.py` (not pushed here; it does not fix the 11 failing tests). The 11 Windows Python failures remain open.
