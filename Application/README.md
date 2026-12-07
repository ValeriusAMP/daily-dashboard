# Application source

This folder contains the complete Daily Dashboard 1.2.0 project. Run npm/Node development and verification commands from **this folder**.

Everyday launchers remain one level above: `../Run Dashboard Locally.cmd` and `../Preview Dashboard.cmd`. `Start Dashboard.cmd` here is the Vite + Electron development launcher.

```text
src/              React interface and live Markdown editor
electron/         Desktop entry, preload, Markdown repository and recurrence recovery
public/           Fonts and image assets
dist/             Current production renderer (needed by the local launcher)
build/            Packaging icons
scripts/          Build, launch and acceptance checks
tests/            Unit/repository integrity checks
node_modules/     Installed dependencies and existing Electron runtime
release/          Directory link to ../release (current installer and unpacked app)
.runtime/         Directory link to ../.runtime (retained profiles, fixtures and caches)
```

Directory links keep existing data paths and build scripts working while avoiding duplicate release/runtime folders. Keep them in place. The source checkout's runtime bootstrap has been updated to this application's current path.

Common commands with Node on PATH:

```text
npm test
npm run build
npm run package
node scripts/check-release-integrity.cjs
node scripts/check-planning-files.cjs
```

On this machine the existing Node executable is `C:\pinokio\bin\miniforge\node.exe`. Browser acceptance checks use `http://127.0.0.1:5173`; start the root preview launcher first. Screenshots are saved under `../docs/verification/screenshots/`.

See [the user/developer guide](../docs/USER-GUIDE.md), [current release notes](../release/RELEASE-NOTES.md) and [architecture](../docs/architecture/).
