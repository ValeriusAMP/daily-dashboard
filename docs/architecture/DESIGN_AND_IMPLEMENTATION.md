# First implementation · 6 November 2026

The approved direction is implemented as a native Windows Electron app, with a React interface and Vite for rapid design iteration. Architecture and source are deliberately separated; the original project reference remains a record of requirements and proposed architecture.

v1 release (7 November 2026): the approved UI is now packaged in an assisted Windows x64 NSIS installer with a destination picker, per-user installation, shortcuts and the original monogram as a black/ivory/crimson app icon. Task content autosaves as before; native close now waits for a renderer flush and protects failed/conflicting drafts. Unchanged polls no longer redraw the board. Only YAML ships as a Node dependency; Electron/frontend tooling remains build-only. Real packaged native file-workflow and restart checks now pass, including a real native export Save dialog. Nineteen storage/export/close tests pass. The installer wizard was inspected but a full install/uninstall cycle was not run. See `V1-RELEASE.md` for the unsigned installer, exact scope, footprint and reproducible build steps; earlier native-verification limitations below are historical.

Archive export addition (7 November 2026): Archive's Export JSON saves a full snapshot and summary counts, verifies the written file, then moves unchanged exported Markdown originals to Recovery (the user's selected policy). JSON preserves complete bodies/metadata and, on desktop, exact original Markdown. It exports all archived tasks, independent of search, and does not infer completion dates. Native repository operations serialize export/cleanup; failed or cancelled saves retain the archive, and partial cleanup is reported. The preview verifies saves through Edge/Chrome's file picker before changing demo storage. `electron/archive-format.mjs` supplies the shared JSON schema; `src/ArchiveExport.jsx` owns the UI. `src/polish.css` softens focus feedback across both themes. Seven additional real-file tests and export browser acceptance supplement prior checks; the native Save dialog still awaits end-to-end validation.

Latest additions (7 November 2026): the board headline can be edited inline and saved as a renderer-local personal preference (`vc-dashboard-headline`). Clicking the selected task card/result again flushes pending changes before closing its editor; save errors/conflicts keep the draft open. Both behaviors work in dark and light modes. Stronger crimson numerals, rules, selection and interaction accents are scoped to light mode in `src/themes.css`; the existing dark palette is preserved. `src/WorkspaceHeadline.jsx` / `src/headline.css` own the inline editing UI. `scripts/check-personalization.cjs` verifies persistence, cancel/empty/error behavior, safe toggling and narrow layouts alongside the existing acceptance checks.

## Settled implementation choices

- Original V·C SVG monogram, bundled Inter/Playfair Display/Source Serif 4, near-black canvas, warm ivory, restrained crimson.
- Three status columns and three aligned priority bands, one scrolling board, sticky status headings, manual drag/reorder.
- Resizable side editor and expanded writing mode. Title, status, priority and deadline are separate from the body.
- CodeMirror preserves the Markdown document; rendered inactive blocks are view decorations. Markdown source is exposed for the active block. Full body source mode is available.
- 650 ms autosave, saved/saving/unsaved/error/conflict feedback; switching tasks waits for pending writes. Native close protects pending unsaved work.
- Generic task creation defaults to To do / Medium; cell creation inherits cell properties. Blank titles are rejected when saving.
- Explicit active/archive search scope, archive restoration to saved properties, manual deletion into recoverable storage. No permanent-delete control.
- UUID-based stable filenames, numeric manual ordering, YAML document updates preserve unknown fields and comments. Duplicate IDs block mutation until corrected.
- Folder polling refreshes externally edited, added, renamed and removed documents. Revision checks before replacement reject stale writes. Failed/conflicting drafts can be copied or recovered as new documents.
- `.dashboard/settings.json` stores editor width. Development workspace selection is stored under `.runtime/app-data`.

## Source boundaries

| Source | Role |
| --- | --- |
| `src/main.jsx` | Board, search, archive, recovery, navigation and drag commands |
| `src/styles.css` | Visual tokens, typography, surfaces, layout, responsive behavior |
| `src/TaskEditor.jsx` | Task properties, autosave and conflict interface |
| `src/MarkdownEditor.jsx` | Markdown editing, source and block preview |
| `src/api.js` | Desktop API adapter and isolated browser design preview |
| `electron/main.cjs` | Window, folder dialog, constrained operation dispatch |
| `electron/preload.cjs` | Isolated renderer bridge |
| `electron/repository.cjs` | YAML parsing, validation, safe writes, archive/recovery, revisions |

## Validation

Storage tests cover real temporary folders, Markdown preservation, unknown metadata, restart, archive, recoverable deletion, invalid documents, duplicate IDs and stale-write protection. Browser acceptance exercises the interface and responsive layouts. Native acceptance exercises actual Electron saves, nested checklists, external reload/conflict handling and restart. `screenshots/` records representative rendered states. Check the task completion report for the latest executed results.

Executed results: production build passed; 8/8 repository tests passed; browser acceptance passed. The native acceptance script is provided but did not pass because the agent's restricted Windows environment prevented Electron renderer/GPU child-process startup. Native folder selection and renderer-to-repository integration remain unverified. Screenshots currently show the browser design preview, not a successful native run.

## Approved visual additions · 7 November 2026

The baseline now includes larger status headings, softly reflective glass cards, glowing drag targets, and a top gradient line for the selected card. Larger card dates show the calendar day in crimson and retain Today/Overdue labels. Priority numerals and interface counts share a restrained red accent. Board/Archive selection uses a fading gradient rule; search focus and primary actions have subtle crimson glow.

Dark remains the initial default. A sun/moon control switches to a near-white light palette with a slight warm tint, white glass surfaces, dark text and the same crimson accents. The light logo retains the exact original SVG paths and crimson character; only the ivory fills become near-black. Appearance is remembered in renderer local storage and does not modify Markdown files. Theme acceptance checks cover initial dark mode, persistence through reloads, logo loading, dates, consistent numeral colors, focus/navigation gradients, the editor, task dialog, archive and a 390px layout.
