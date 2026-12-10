# Android tablet APK

The APK bundles the same React renderer, Markdown repository, and recurring-task recovery logic as Windows. An Android WebView hosts the renderer offline. A restricted native bridge provides private Markdown storage, clipboard, external browser links, and file pickers for import/export. The app requests no Internet or broad filesystem permission.

## Build

Install Node.js (compatible with the app lockfile), JDK 17+, SDK Platform 35, Android Build Tools 35.0.0, and Python 3. From `Application/`, run `npm ci`, `npm test`, then `bash scripts/build-android.sh` with `JAVA_HOME`, `ANDROID_HOME`, `DASHBOARD_KEYSTORE`, and `DASHBOARD_KEYPASS_FILE` set. Use a personal release keystore with alias `dashboard`; keep both it and the password outside the repository. Keep the same signing key, keep the same package ID, and increase `versionCode` for updates. Outputs are in `.runtime/android/`.

The build checks the bundled JavaScript bridge against an actual temporary Markdown tree via a filesystem test double, compiles the native app, and verifies the signed APK. This does not replace a physical tablet test.

## Data and updates

- The tablet owns its own workspace. It has no automatic sync with Windows or the browser preview. Alerts do not fire when the app is closed.
- The workspace picker can import Markdown task files from a selected directory or its `tasks` subdirectory into an empty board. This copies files, not a live mount. It is not a full backup restore wizard; app preferences, Recovery and alerts are not imported through this picker.
- Export a workspace ZIP from the menu before uninstalling. Install later APKs over the existing app if signed by the same key; do not uninstall to perform a routine upgrade.
