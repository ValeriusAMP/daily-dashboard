# Daily Dashboard · V·C

Project layout: everyday launchers are at the project root; application source and all npm/Node commands belong in `Application/`. The current installer and release notes are in `release/`. Reference assets and verification screenshots are under `docs/`.

A Windows desktop workspace over a folder of ordinary Markdown task files. **v1.2.0** uses React + Vite + Electron and runs offline.

Version 1.2 includes the approved formatted-editing fix, groups, weekly recurring tasks and corrected group layouts in the desktop app. Groups and repeat settings now persist in the Markdown workspace. Completing a recurring task prepares its next occurrence while preserving the finished note. See [current release notes](../release/RELEASE-NOTES.md). Close an existing app window and relaunch to load the new interface and backend.

For browser-only experimentation, run `Preview Dashboard.cmd` and open `http://127.0.0.1:5173`. Its example tasks remain separate from the desktop workspace. The preview and desktop repository share the same calendar and recurrence rules.

## Open the app

**On this machine, Smart App Control currently blocks the unsigned installer.** Use **`Run Dashboard Locally.cmd`** from this source checkout. It prepares a development entry for the existing stock Electron runtime and opens the built interface with the real Markdown backend, without a Vite server or installation. This route was successfully launched and visually verified on 7 November 2026. Windows policy, certificate stores, executable binaries and Electron sandbox settings remain unchanged. The selected task folder and normal application preferences are retained. This is a source-development route, not a signed redistributable app; it depends on Windows continuing to permit the installed runtime.

For ordinary use, open **`release/VC-Daily-Dashboard-Setup-1.2.0-x64.exe`**, choose an installation location, and launch from the desktop or Start menu. On first launch, choose a dedicated task folder. The installer contains the complete runtime; recipients do not need Node, npm, the source project or the preview server. Task changes autosave directly to local Markdown. See `release/START-HERE.txt` and `release/RELEASE-NOTES.md` for distribution notes and verification limits.

For development, double-click **Start Dashboard.cmd**. It opens the native desktop app and runs the development server on `127.0.0.1:5173`. Close that development app to stop its server.

The launcher uses the existing Node runtime at `C:\pinokio\bin\miniforge`. With another Node installation, run `npm start` in this directory.

The browser at `http://127.0.0.1:5173` is a separate **design preview** with example tasks stored in browser local storage. Use the desktop window for real Markdown files. The preview is clearly labelled and does not access your task folder.

## Using the workspace

- Create groups with **New group** beneath the headline, or assign them through **Group** in a task's editor. Click a card's group label to filter. Tasks created while a group filter is selected inherit it. Groups remain available when empty; cards move and archive independently.
- Use **Repeat** on an unfinished task to select weekdays, a current deadline and reusable starting content. Moving it to Done prepares a new To do occurrence using that template with unchecked checklist items. The finished note keeps its body, deadline and completed items. Archiving alone does not repeat a task. **Open next occurrence** follows the history link; **Stop repeating** belongs to the open occurrence's settings.
- Right-click in the document body for Style, Paragraph, Lists, Insert and Editing commands. Commands work on the selected text or current line in both Live preview and Source. Tables have a small rows/columns picker; links have text/address fields.
- Use **Shortcuts** at the bottom-right, or **F1**, for the searchable keyboard guide. Ctrl+B is bold, Ctrl+I italic, Ctrl+Shift+9 a checklist, and Ctrl+Enter toggles a checkbox. Tab/Shift+Tab indent/outdent list items; Enter continues lists. Ctrl+K remains dashboard search and Ctrl+Shift+K inserts/edits a link.
- Archive directly using the icon at the right of a card, its right-click menu, the editor's labelled Archive button, or by dragging onto the Archive tab. The tab becomes a highlighted “Drop to archive” target while dragging. A successful archive shows an **Undo** action for eight seconds. Undo restores the task only if its file has not changed since archiving.
- Click the board headline to personalize it, then Save. Cancel or Escape discards an edit. Your saved phrase is remembered on this device, separately in the browser preview and desktop app.
- Click an open task's card again to close its editor. Pending changes save first; a save failure or conflict keeps the editor open.
- Add a task inside a cell to inherit its status and priority. The top New task action defaults to To do / Medium.
- Drag between cells to change status and priority; drop onto a card to insert before it, or onto empty cell space to append.
- Open a task to edit its title, status, priority, deadline and Markdown. Changes autosave after 650 ms. The save indicator confirms when the file has been written.
- Live preview keeps native editable lines: single-click to edit formatted text, double-click to reveal that block's Markdown, and Escape to return to formatting. Enter continues lists/checklists on the correct line; an empty item exits the list. Source mode shows the entire Markdown body. Checkboxes can be toggled directly. Ctrl-click a standard HTTP/HTTPS link to open it in your browser.
- Expand the editor for longer writing. Drag its left edge to resize; a focused divider also accepts Left/Right arrow keys.
- Search titles and body content with the search box (`Ctrl K` or `/`). Search scope explicitly selects active or archived tasks.
- Use the sun/moon button next to search to switch between dark and light mode. Dark is the initial default; your choice is remembered on this device. Light mode uses the original monogram paths with near-black letters and the original crimson character.
- Card deadlines show a larger calendar date with the day in crimson; Today/Overdue labels remain visible below it. Priority numerals and interface counts share the same accent.
- Task actions are in the editor's `…` menu. Archive keeps the task out of the board. Delete moves it to Recovery, accessible from the workspace `…` menu. Recovery does not permanently delete files.
- In Archive, **Export JSON** saves all archived tasks with their full notes and metadata, then moves the exported originals to Recovery. Search does not limit the export. Cancelling or a failed save leaves the archive unchanged; changed or locked files stay available for review.
- External edits refresh automatically. When a local draft conflicts, choose the file version, copy the draft, or save the draft as a new task. Save failures keep the editor open and offer retry/copy.

## Iteration workflow

Edit `src/styles.css` for layout and card surfaces, `src/themes.css` for theme colors and interaction accents, `src/main.jsx` for workspace layout, `src/TaskEditor.jsx` for task properties/saving, and `src/MarkdownEditor.jsx` for Markdown behavior. `src/theme.js` remembers appearance separately from task data; `src/DateParts.jsx` formats calendar dates with numeric accents. Vite updates the interface immediately; Electron main-process and preload changes require restarting the app. Save task edits before changing source files that may reload the window.

`electron/repository.cjs` owns all file operations. React calls a small isolated preload API, rather than accessing the filesystem directly. Electron uses context isolation, sandboxing and disabled renderer Node integration, following the [Electron security guidance](https://www.electronjs.org/docs/latest/tutorial/security).

```text
npm start          # Vite + native desktop window, fast UI updates
npm run build     # Build the production interface
npm run desktop   # Open the built interface in Electron
npm test          # Storage integrity tests
npm run package   # Offline Windows x64 installer with a directory picker
node scripts/check-ui.cjs       # Browser interaction checks (requires Edge)
node scripts/check-theme.cjs    # Theme persistence, logo, dates, accents and layouts
node scripts/check-personalization.cjs # Headline persistence and safe card toggling in both themes
node scripts/check-export.cjs   # Export UI, save failure/cancel, Recovery and subtle focus checks
node scripts/check-desktop.cjs  # Real Electron/file persistence checks
node scripts/check-refinements.cjs # Formatting, menus, shortcuts, archive paths, Undo and layouts
node scripts/check-refinements-files.cjs # Renderer + real Markdown files, save failure and Undo protection
node scripts/check-live-editing.cjs # Formatted editing, click behavior and actual caret/line geometry
node scripts/check-planning.cjs # Group and weekly recurrence browser acceptance
node scripts/check-group-layout.cjs # Long names, repeated creation/filtering and responsive overlap checks
node scripts/check-planning-files.cjs # Production renderer + real Markdown groups, recurrence, restart and exports
node scripts/check-release-integrity.cjs # Compare packaged files with current source/build and record installer checksums
node scripts/prepare-native-qa.cjs # Isolated packaged-runtime fixture (normal Windows launch)
node scripts/check-packaged.cjs # Real packaged renderer/repository acceptance via the fixture
```

Dependencies are pinned in `package-lock.json`. To reinstall, use `npm ci`. If Electron's installer is skipped or its download cache is restricted, `node scripts/install-electron.cjs` downloads the version specified by the lockfile into the workspace and verifies its published SHA-256 checksum. Node 24 is used here.

## File contract

Archive exports are UTF-8 JSON (`schema_version: 1`, `kind: vc-dashboard-archive`) with an export timestamp, summary counts by status/priority, and full task records. Native exports also include each original Markdown file, including YAML comments and unknown metadata, in `markdown`; `body` contains the notes alone. Nothing is AI-summarized or discarded. Give the JSON to your reporting tool or AI. Archive membership does not imply completion, and due dates are deadlines; existing tasks have no creation/completion/archive timestamps, so the export does not infer a monthly date range.

The desktop app uses a Save dialog. The browser preview uses Edge/Chrome's save-file picker and verifies the saved JSON before updating example tasks. Other preview browsers must use the desktop app or a supported browser for this operation. Browser export checks simulate the picker; repository tests cover actual disk writes. Restart an already-open desktop app after this feature's main-process changes.

```text
Your chosen folder/
  tasks/*.md
  .dashboard/settings.json
  .dashboard/groups.json
  .dashboard/trash/*.md
  .dashboard/conflicts/*.json
  .dashboard/transactions/*.json
```

Task metadata uses the proposed schema in [PROJECT_REFERENCE.md](architecture/PROJECT_REFERENCE.md): schema version, UUID, title, status, priority, optional calendar-date deadline, manual order, and archive flag. Filenames remain stable on title changes. Unknown YAML fields/comments and the Markdown body survive property updates. Unrecognized or malformed documents are listed for attention and remain untouched. Writes are serialized and use temporary-file replacement with revision checks. Search is derived from the current files.

Version 1.2 adds optional `group_id` / `group_name`, a weekly `recurrence` object (weekdays, series identity and Markdown starting content), and previous/next occurrence IDs. Every occurrence remains a separate `.md` file in `tasks/`; groups do not create subfolders. Group definitions retain empty groups in `.dashboard/groups.json`. Existing task files require no bulk conversion. JSON exports retain group/recurrence metadata, occurrence notes and original Markdown.

Completion uses a durable recovery journal before changing the parent and publishing its successor. Successful saves clean up the journal. Interrupted work is recovered before subsequent reads/writes; unexpected external edits stop recovery and preserve the documents for review. Exclusive successor publication requires a local filesystem supporting hard links (the Windows NTFS workflow is tested). A failed publish normally rolls back; a failed rollback retains the journal for recovery. This supplements, rather than replaces, a vault backup.

The selected folder preference is held in `.runtime/app-data` during development and `%APPDATA%\VC Daily Dashboard` in the installed app. Chromium's local cache and appearance/headline preferences stay in that same app-data directory. Panel width belongs to the task folder's `.dashboard/settings.json`. There is no service, tray resident or login startup entry; the app exits when its last window closes. The installer/uninstaller leaves the separately chosen task folder intact.

## Known limits

This is an unsigned internal release, without automatic updates. One desktop instance per profile is allowed. External changes are checked every 1.6 seconds; unchanged boards no longer redraw on every poll. Revision checks also protect saves. There is a very small check-to-replacement race if another application writes at precisely the same instant, so this is not a collaborative editing system. Recovery/conflict copies are not a full backup service. Task-folder symlinks, network filesystems and simultaneous editing from other dashboard installations have not been validated.

Validation for **1.2**: all **52** unit/repository tests pass, including completion rollback, interrupted-write recovery, stale edits, duplicate prevention and retained Markdown/YAML comments. The production renderer was tested against the real file repository for groups, recurrence, restart, export and Recovery. Browser checks cover the approved editor, layout and planning flows. Native-window automation was unavailable because its helper could not connect; shell Electron launch still fails with the documented AppContainer ACL restriction. No security settings were changed. See `release/RELEASE-NOTES.md` for the scope; historical native checks remain in the earlier release notes. A full install/uninstall cycle has not been run.

Source mode is body-only; metadata is edited through the property controls. Image attachments, embedded HTML, notifications, cloud sync, reports and permanent deletion are outside this version. Weekly recurrence is completion-driven, with no background reminders or automatic backlog of missed dates. The bundled Latin fonts use Windows fallbacks for Chinese and other scripts.

Design and behavior references remain in [PROJECT_REFERENCE.md](architecture/PROJECT_REFERENCE.md), [DESIGN_AND_IMPLEMENTATION.md](architecture/DESIGN_AND_IMPLEMENTATION.md), and [reference assets](reference-assets/).
