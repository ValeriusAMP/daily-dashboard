# Daily Dashboard — session checkpoint

**Updated:** 7 November 2026 (Asia/Shanghai)  
**Workspace:** `C:\Users\victo\Desktop\AI Projects\Daily task dashboard`  
**Version:** `1.0.0`, unsigned internal Windows x64 release  
**Current state:** v1 is built, but Smart App Control blocks its unsigned installer on this machine. The real application was successfully launched through the existing stock Electron runtime using the source-development route described below. Windows security settings remain unchanged. The unsigned installer is not yet suitable for installation on this protected machine.

## Latest phase — local development launch under Smart App Control · 7 November 2026

- Code Integrity event **3077** confirms the installer is blocked by policy `VerifiedAndReputableDesktop`; `VerifiedAndReputablePolicyState` reads `1`. The wording about an organization's Device Guard policy does not by itself prove this is enterprise enrollment. No policy configuration was changed.
- The installer and stock Electron EXE report `NotSigned`; the existing Node runtime is validly signed by OpenJS. Nevertheless, normal Windows desktop launch of the **existing stock Electron runtime is currently permitted**. The runtime EXE SHA-256 was checked against `electron.exe` inside the previously checksum-verified original Electron ZIP and matches exactly.
- A direct `npm start` attempt from the agent shell reached Electron startup and then failed its agent-sandbox filesystem ACL check. That is distinct from the installer signing-policy block; no new Code Integrity 3077 event was observed for the development launch during this check. The launcher previously returned a misleading zero exit status on that runtime crash; do not use its exit code as proof of startup.
- Chosen route: **Path A, normal local development runtime**. `Run Dashboard Locally.cmd` invokes `scripts/prepare-local-run.cjs`, then starts the existing `node_modules/electron/dist/electron.exe`. Preparation writes only a marked `resources/app/package.json` + `bootstrap.cjs` under the checkout's Electron installation. Electron's ordinary unpacked app entry loads this project's `electron/main.cjs`; by default it uses the built `dist` UI (`DASHBOARD_DEV=0`). Explicit `DASHBOARD_DEV=1` still enables the original Vite workflow. No EXE/DLL patching, renaming, signing, certificate import, policy change or sandbox-disable flag is involved.
- The running window was visually verified: title **Daily Dashboard · V·C**, file URL to this checkout's `dist/index.html`, **Local workspace**, real task-folder selector showing the previously saved Documents folder, and the correct board/theme/logo. No example tasks were added to that folder as part of this launch check. The app is left open for the user.
- The preparation helper is repeatable and refuses to replace another application's runtime entry. Reinstalling dependencies may remove this local entry; run the CMD again to regenerate it. `scripts/after-pack.cjs` removes this marked development entry from copied release runtimes so absolute checkout paths never ship in an installer.
- Merely switching NSIS to an unpacked EXE/ZIP does not establish trust in an unsigned app binary. Creating a self-signed certificate does not satisfy Smart App Control's trusted-provider requirement. Proper signed distribution, or a policy-owner-approved test environment/rule for managed App Control, remains the long-term release path. The existing installer/checksum are unchanged.

## Previous phase — Windows v1 installer · 7 November 2026

- Deliverable: `release/VC-Daily-Dashboard-Setup-1.0.0-x64.exe`, plus `release/START-HERE.txt`, `release/SHA256SUMS.txt`, and `V1-RELEASE.md`. The user only needs the Setup EXE to install/share. No Node/npm/browser/source checkout is required on the destination PC.
- Assisted **per-user NSIS** installer with installation-directory selection, desktop and Start menu shortcuts, no admin elevation by default, normal uninstall registration, and no login startup/service/tray behavior. The native installer wizard was inspected through its directory page, then cancelled without installing. The separate task folder is retained on uninstall. Preferences/cache live in `%APPDATA%\VC Daily Dashboard`.
- Original V·C vector paths rendered into a rounded black tile with ivory and crimson, including a seven-size `build/icon.ico` and `electron/icon.png`. Icons are applied to the app EXE, window/taskbar, installer and uninstaller. The app starts dark, and persists later theme choices.
- Task edits continue to autosave after 650 ms; no Save click is needed. New `electron/close-guard.cjs` / preload handshake flushes pending writes before native window close. Errors/conflicts allow keep-editing or explicit discard, with keep-editing as the default. Existing renderer before-unload protection remains a fallback.
- Runtime packaging includes bundled UI/assets plus **only `yaml`** as a Node dependency; frontend/build tools moved to devDependencies and lockfile updated offline. Only English and Simplified Chinese runtime locales are retained. Third-party notices and three font licenses are included; copied development `debug.log` is excluded by `scripts/after-pack.cjs`. Production web-content HTTP(S) requests and permission requests are blocked; ordinary links open externally through the existing main-process bridge. Spellchecker downloads are disabled.
- Idle polling remains 1.6 seconds for external edits, but unchanged listings no longer redraw the board. Snapshot keys include the local calendar day so deadline labels still update at midnight.
- `scripts/package.cjs` preserves the Windows process environment when electron-builder 26.18 invokes its uninstaller generator (the upstream call otherwise passes only `__COMPAT_LAYER`, causing `spawn UNKNOWN`). Packaging uses the installed, checksum-verified Electron runtime and workspace-local builder cache. No Electron sandbox/security flags were weakened.
- Current normal desktop test window may still be open from `release/win-unpacked`. It was left undisturbed after concurrent user input was detected. Final packaging used `.runtime/v1-final` to avoid replacing the running executable. The final installer is copied from that staging output into `release/`; the old unpacked development output is not the distribution artifact.
- **Verification:** all **19** repository/export/close tests pass. Core browser, export and personalization checks pass after idle-redraw changes; theme checks passed during this phase. The actual packaged renderer and repository passed real-file autosave, nested checklist, deadline, external reload, conflict recovery, archive JSON, Recovery, native close flushing and restart checks. `scripts/prepare-native-qa.cjs --staging` builds an isolated hard-linked runtime with a separate test profile/vault; only its bootstrap opens a loopback DevTools port and supplies automated dialog destinations. These test hooks are **not shipped**. Launch its returned EXE via normal Windows, then run `scripts/check-packaged.cjs` and `--restart` after relaunching. `acceptance.json` / `idle-metrics.json` under the latest `.runtime/native-qa-*` record evidence. A separate fixture also exercised the real native JSON Save dialog successfully.
- Installer signing remains **NotSigned**; Windows may display an unknown publisher/reputation warning. No trusted signing certificate was available. Do not claim a full installed/uninstalled acceptance cycle or that the program is ultralight: Electron carries its runtime, and resource measurements are recorded honestly in `V1-RELEASE.md`.

## Previous phase — archive export and softer focus · 7 November 2026

- Archive has a restrained **Export JSON** button. It exports **all** archived tasks even when search filters the list, flushes pending editor saves, then closes the editor while exporting. Empty archive disables the button.
- JSON has `schema_version: 1`, `kind: vc-dashboard-archive`, `exported_at`, `source`, reporting notes, summary counts by status/priority, and complete task records with Markdown bodies. Native exports also include the exact original Markdown in `markdown`, preserving YAML comments/unknown metadata. No AI-generated summary, invented completion date or inferred monthly interval: existing documents do not track creation/completion/archive times.
- Native flow: Save dialog, serialized repository snapshot, flushed temporary-file write, atomic rename, read-back verification, then revision-checked moves into `.dashboard/trash`. The user explicitly chose **Recovery and clear archive**, not permanent deletion. Cancel/write/verification failure leaves archived documents untouched. Changed or locked files are not cleared; the receipt reports partial cleanup. Active tasks, newly archived tasks queued after the snapshot, and previous Recovery entries are untouched.
- Browser preview uses Edge/Chrome `showSaveFilePicker`, writes/closes and reads back the JSON, then persists cleared demo tasks. Unsupported browsers get an actionable error. Browser storage failure after saving retains the archive and reports this. Preview and real folders remain separate.
- `src/polish.css` replaces bright focus rectangles with muted 1 px cues and fine title underlines in **both themes**, including task titles, properties, headline editing, search and task creation. The stronger light-mode static accents from the prior phase remain. The user authorized this later interaction polish for both themes.
- Source: `src/ArchiveExport.jsx`, `src/polish.css`, `src/api.js`, `src/main.jsx`, `electron/archive-format.mjs`, `electron/repository.cjs`, `electron/main.cjs`.
- Verification: production build; all **15** storage/export tests (8 existing + 7 export); core UI, themes, personalization and export browser acceptance. Browser export picker is simulated; repository export tests write real temporary files. Native Save dialog/renderer integration is still unverified, consistent with the pre-existing Electron startup limitation. No dependency changes. Restart a running desktop app for the new main-process export operation; Vite preview remains `http://127.0.0.1:5173`.
- New screenshots: `screenshots/light-soft-title-focus.png`, `dark-soft-title-focus.png`, `light-archive-exported.png`, `dark-archive-exported.png`, `light-archive-export-narrow.png`, `dark-archive-export-narrow.png`, `light-archive-retained.png`. All use isolated demo fixtures.

## Previous phase — personalization and interaction polish · 7 November 2026

The user authorized these three changes after the previous visual-baseline checkpoint:

- **Editable board headline, both themes:** click the phrase to edit inline, then Save. Cancel/Escape discards the draft; whitespace-only phrases cannot be saved. Keyboard focus returns to the headline after saving/cancelling. Preference-write failures preserve the draft and show an error for retry. The saved phrase is renderer-local under `vc-dashboard-headline`, like the existing theme preference. It is shared across task folders on that device/profile; browser preview and Electron have separate storage. Task documents are unchanged. Search/archive/recovery retain their contextual headings.
- **Click-again closing, both themes:** clicking the currently selected task again closes its panel through the same `flush()` save protection as switching tasks. This also works in search/archive results. Pending autosave completes before closing; errors/conflicts keep the panel and draft open. The X remains available, including narrow/expanded layouts where the board is hidden.
- **Stronger light-mode red:** numeral/date accents now use the original crimson `#c8102e`. Masthead/column/navigation/document rules, selected-card treatment, search focus and drag feedback are more visible against the light canvas. All existing accent changes are scoped under `:root[data-theme=light]` in `src/themes.css`; the existing dark theme remains unchanged.

New source: `src/WorkspaceHeadline.jsx` and `src/headline.css`. Task toggle: `src/main.jsx`. New browser acceptance: `scripts/check-personalization.cjs`, covering persistence, blank/cancel/Escape behavior, focus, preference-write retry, immediate autosave flushing, stale-revision protection and narrow layouts in both themes. Production build, existing core UI/theme browser checks and all eight repository tests pass. Native Electron acceptance remains pending as documented below. Preview remains `http://127.0.0.1:5173`; do not publish or replace this local desktop workflow.

Screenshots: `screenshots/dark-headline-edit.png`, `light-headline-edit.png`, `dark-personalized.png`, `light-personalized.png`, `light-headline-narrow-edit.png`, and `light-headline-narrow.png`. These use isolated automated fixtures, not the user's actual saved phrase or tasks.

## Start here next session

1. Read this checkpoint, then `PROJECT_REFERENCE.md` for the agreed product scope.
2. Read `README.md` for launch instructions and `DESIGN_AND_IMPLEMENTATION.md` for implementation decisions.
3. Inspect the source relevant to the requested new feature before changing it. Preserve the approved design and existing task documents.
4. Distinguish the browser demo from the real desktop/file workflow. Read the latest v1 native evidence and installer verification limits in `V1-RELEASE.md`.

The prior instruction to preserve the approved baseline is superseded only by the authorized changes above. Additional features will be specified step by step by the user.

## Product and architecture

A Windows desktop task board over a user-selected local folder of Markdown files. Files are the source of truth; there is no hosted backend or account system.

- Three status columns: **To do / Doing / Done**.
- Three priority rows: **High / Medium / Low**. Together they form nine cells.
- Dragging changes status and/or priority. Dropping onto a card inserts before it; dropping onto cell space appends. Order is manual and persists in metadata.
- Cards open a resizable side editor. It can expand for longer writing.
- Task title, status, priority and optional calendar-date deadline are editable properties above the Markdown body.
- CodeMirror supplies live Markdown preview: inactive blocks render; clicking a block reveals its source. Source mode shows the entire **body**, not YAML front matter.
- Supports headings, emphasis, lists, nested checklists, links, block quotes, code and tables. Checklist items stay inside their parent document.
- Autosave is debounced by 650 ms, with saved/saving/unsaved/error/conflict feedback. Task switching waits for pending saves. Unsaved work has close protection.
- Title/content search has explicit Active / Archive scope. Completed tasks are archived manually. Archive restoration retains status and priority.
- Deletion moves documents into recovery; permanent deletion is not exposed.
- External file changes are polled every 1.6 seconds. Revision checks reject stale saves. Conflicting drafts can be copied or saved as a new task; repository-detected conflicts also preserve a JSON copy.
- Due dates use the computer's local calendar date. Today/Overdue cues refresh with board polling. Completed/archived tasks retain dates without active overdue warnings.

The original architecture reference predates implementation. Its framework choice is now settled as **React + Vite + Electron**, with CodeMirror, marked/DOMPurify and YAML. Do not interpret historical statements such as “implementation has not started” as the current state.

## Approved visual baseline — preserve

The design derives from the user's V·C HTML templates, adapted to a working desktop interface.

- Near-black dark canvas, warm ivory text, restrained crimson, fine rules and editorial typography.
- Exact original SVG monogram; bundled Playfair Display for major headings, Source Serif 4 for documents and Inter for controls/cards. System fallbacks handle non-Latin scripts.
- Clearly visible 17 px status headings, with matching icons and numeric counts.
- Subtle glass cards: translucent gradients, soft highlights, thin borders, modest rounding and depth.
- Drag targets use a quiet crimson glow instead of dashed borders. Insertion markers use a glowing gradient line.
- A selected card has a **top gradient line**, visible only while selected. The former left-side red stripe was removed.
- Fine crimson masthead, column and document rules.
- Larger card dates show the day/month, with the day number accented in red. Today/Overdue remains visible below the date. Other-year dates also show the year.
- All three priority numerals and interface counters use a matching reddish accent. This does not recolor arbitrary numbers inside user documents.
- Board/Archive selection uses a fading crimson gradient underline. Search focus and primary actions have subtle red glow.
- Reduced-motion behavior is preserved. Narrow windows keep the board horizontally scrollable; opening an editor at narrow widths gives it the available workspace.

### Light mode

- **Dark is the initial default**, independent of OS theme.
- A sun/moon button next to search switches themes and remembers the choice in renderer local storage (`vc-dashboard-theme`).
- Light canvas: `#F7F6F3`, nearly white with a slight warm tint. Light editor: `#FCFBF9`. White glass cards, near-black text, quiet gray borders and the original crimson.
- `public/logo-light.svg` preserves the exact original vector paths and crimson character. Only the two ivory fills become near-black (`#18181B`). No badge or redesigned logo.
- The user approved trying the near-white/warm treatment, reviewed the implemented result, and then requested this checkpoint without further changes.
- Theme changes do not alter task Markdown files. Panel width remains a separate folder preference.

## Source map

| File | Responsibility |
| --- | --- |
| `src/main.jsx` | Workspace, board, drag commands, search, archive, recovery, theme control |
| `src/styles.css` | Base visual system, layout, glass cards, drag and selection states |
| `src/themes.css` | Light palette, shared number/date accents, navigation/focus glow |
| `src/theme.js` | Initial dark default and persisted theme selection |
| `src/DateParts.jsx` | Calendar date display with separately styled day/year |
| `src/TaskEditor.jsx` | Properties, autosave, save feedback and conflict choices |
| `src/MarkdownEditor.jsx` | CodeMirror, block preview, source mode, checklist widgets |
| `src/api.js` | Desktop API adapter; independent browser-demo storage and seed tasks |
| `electron/main.cjs` | Native window, folder dialog, constrained operation dispatch, close protection |
| `electron/preload.cjs` | Isolated renderer bridge |
| `electron/repository.cjs` | YAML validation, file operations, revision checks, safe writes, recovery |
| `scripts/start.cjs` | Starts/reuses Vite, then starts Electron in development mode |
| `scripts/install-electron.cjs` | Workspace-local Electron download with SHA-256 verification |
| `tests/repository.test.cjs` | Eight storage-integrity tests |
| `scripts/check-ui.cjs` | Browser acceptance for the core UI |
| `scripts/check-theme.cjs` | Theme persistence, logo, dates, accents and layout checks |
| `scripts/check-desktop.cjs` | Legacy direct-launch acceptance; restricted agent shell still prevents startup |
| `scripts/check-packaged.cjs` | Packaged native acceptance through an isolated normal-desktop launch; passed |

Electron is pinned to `44.10.2`. Exact installed dependency versions are recorded in `package-lock.json`. The renderer uses context isolation and sandboxing; Node integration is disabled.

## Launch and iterate

The machine's ordinary shell did not have Node/npm on PATH. A working Node 24 installation was found at:

```text
C:\pinokio\bin\miniforge\node.exe
C:\pinokio\bin\miniforge\node_modules\npm\bin\npm-cli.js
```

**Desktop:** double-click `Start Dashboard.cmd`. It adds that runtime directory to its own PATH and runs `scripts/start.cjs`. Choose a dedicated task folder on first use.

**Browser preview:** `http://127.0.0.1:5173`. It is a labelled design preview with example tasks stored in browser local storage. It does **not** operate on the user's Markdown folder. Browser and Electron storage are separate.

If the preview server has stopped, start it from the workspace in PowerShell:

```powershell
& 'C:\pinokio\bin\miniforge\node.exe' node_modules\vite\bin\vite.js --host 127.0.0.1
```

Commands with a Node/npm-enabled shell:

```text
npm start
npm run build
npm run desktop
npm test
node scripts/check-ui.cjs
node scripts/check-theme.cjs
node scripts/check-desktop.cjs
```

Vite updates React/CSS changes quickly. Electron main/preload changes require restarting the desktop app. Save any real task edits before changing code that may reload the window.

`dist/` contains the latest successful production UI build. `npm run package` builds the assisted Windows x64 installer. The unsigned v1 installer was built and its wizard inspected; packaged native workflow checks passed. A full install/uninstall cycle and automatic updates are not part of the completed verification.

## Persistence contract

```text
Chosen Task Folder/
  tasks/*.md
  .dashboard/settings.json
  .dashboard/trash/*.md
  .dashboard/conflicts/*.json
```

YAML task properties: `schema_version: 1`, UUID `id`, `title`, `status`, `priority`, optional `due` (`YYYY-MM-DD`), numeric manual `order`, and boolean `archived`.

Filenames contain a title-derived slug plus UUID and remain stable when titles change. Unknown YAML fields/comments and the exact Markdown body survive property updates. Unrecognized/malformed files are reported without rewriting them; duplicate task IDs block mutations until corrected. Writes are serialized and use temporary-file replacement with revision checks.

Development folder selection is stored in `.runtime/app-data/workspace.json`; production uses Electron's normal user-data location. Editor width belongs to the selected folder's `.dashboard/settings.json`. No real user task-folder selection was confirmed in this conversation.

## Verification and remaining limitations

**Passed during this work:**

- Production Vite build, including the final theme/date/accent changes.
- All **8 repository tests**: creation/movement/archive/restart; unknown metadata and body preservation; stale-write rejection/conflict copy; recovery without overwriting reused filenames; invalid/duplicate metadata; body-only front matter preservation; calendar-date validation; simulated failed replacement preserving the original and cleaning up temporary files.
- Core browser acceptance: edit/autosave/source modes, creation, search, archive/restoration, deletion/recovery, drag, reload and smaller layouts. Re-run successfully after the final changes.
- Theme acceptance: initial dark mode; switching and persistence through reload; light logo loading; date-day rendering; equal priority numeral colors; navigation/search gradients; editor, task dialog, archive and a 390 px layout.
- Visual inspection of desktop, selected cards, drag targets, light/dark themes, light editor and narrow layouts.

**Historical restriction, resolved for v1 native workflow checks:** Electron launched directly from the restricted agent shell still fails its sandbox/runtime startup checks. Normal desktop launch of the packaged executable succeeds, with sandboxing enabled. The isolated native checks described in the latest phase now verify renderer-to-repository persistence, export and close/restart behavior. This does not substitute for a full install/uninstall cycle.

The build emits a non-fatal JavaScript chunk-size warning. It still completes successfully. No performance regression was established.

Other first-version limits:

- One native instance; no accounts, cloud sync, collaboration, notifications, daily reset, reports or permanent-delete UI.
- Live preview exposes syntax for an entire active block, rather than just the exact cursor token. Source mode is body-only.
- Polling is used for external changes, rather than an OS watcher. There remains a small check-to-replacement race with truly simultaneous external writers.
- Recovery and conflict copies are not a complete backup/version-history system. Network folders, symlinks and concurrent dashboard installations are not validated.
- This directory is **not a Git repository**. This checkpoint is a context document, not a version-control commit or source backup.
- `.runtime/`, `.npm-cache/`, `node_modules/`, and generated build/test files exist locally. A few unusually named top-level directories were observed but not investigated; do not delete unrelated files as part of resuming feature work.

## Visual references and screenshots

Original external references:

```text
C:\Users\victo\Desktop\AI Projects\General Info\VC Aggregator Design Reference.md
C:\Users\victo\Desktop\AI Projects\General Info\AI Projects.html
C:\Users\victo\Desktop\AI Projects\General Info\AI Projects - 简体中文.html
```

The HTML Designer skill was applied to the visual language; the desktop app is a React implementation, not a generated static portfolio. Original interaction screenshots remain in `Reference Assets/`.

Useful current captures (all **browser preview**, not native acceptance evidence):

- `screenshots/dark-mode.png`
- `screenshots/light-mode.png`
- `screenshots/light-editor.png`
- `screenshots/light-new-task.png`
- `screenshots/light-archive.png`
- `screenshots/light-narrow.png`
- `screenshots/drag-glow.png`

Screenshot fixtures differ slightly: automated checks create/edit example tasks and dates in isolated browser contexts. Do not infer actual user tasks from those images. The source code and this approved baseline are authoritative.

## Suggested opening context for the next session

> Read CHECKPOINT.md and PROJECT_REFERENCE.md in this workspace. The visual baseline is approved, including dark/light mode, glass cards, crimson accents and date styling. Preserve it while adding the new features I specify. Check the native verification limitation before claiming real desktop acceptance.
