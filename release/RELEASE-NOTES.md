# VC Daily Dashboard 1.3.0

- Adds a compact Alerts strip in the board toolbar, with one-time and monthly reminders, optional advance notice, overdue status, and one-click completion.
- **Workspace menu → Check for updates** opens the GitHub release page. It does not install updates automatically.

**Windows x64:** Run `VC-Daily-Dashboard-Setup-1.3.0-x64.exe` for a fresh installation. To upgrade an installed copy, close the app and run the same installer with the same Windows account, install scope, and destination. Do not uninstall first. Back up your task folder before updating. The installer is unsigned. If Windows policy blocks it, do not disable protections; existing source-launcher users can update their current checkout instead.

Verification covers automated tests, browser interaction, the production build, and Windows package integrity. A Windows in-place upgrade on a user's machine was not exercised.

## Previous release: 1.2.0

Source paths mentioned below are relative to `Application/`. Installers remain in the project root's `release/` folder.

Windows x64, built 8 November 2026. Unsigned internal release incorporating the approved editor, grouping, recurrence and group-layout previews.

## Included changes

- Formatted editing keeps native CodeMirror lines in place. Single-click edits without exposing whole Markdown blocks; double-click reveals a block's syntax, Escape returns to formatting, and Source shows the whole body. Enter continues checklist/list items on the actual new line; an empty item exits the list.
- Groups are available in the desktop app. Create them below the headline or from the task editor, assign existing tasks, click labels to filter, and create tasks within a selected group. Individual cards move and archive independently. Empty groups persist.
- Weekly recurrence supports selected weekdays, a current deadline and reusable starting content. Done creates the next To do occurrence, retaining title, group and priority and resetting template checkboxes. Finished notes and checklist states stay with their original occurrence. Early completion retains the intended schedule; late completion skips missed dates. Archive alone never generates a successor.
- Occurrences have stable series and previous/next IDs. Re-completing an older task does not create another successor. Finished tasks link to the next occurrence; repeat settings are edited on the current occurrence.
- Group selectors shrink and wrap within available space. Badges have separate click areas from card controls, long names remain within cards, and narrow cards put the deadline below the title.
- Existing formatting shortcuts, right-click menus, shortcut guide, archive paths, Undo, search, appearance and JSON export remain included.

## Markdown and compatibility

Existing task folders are reused without a bulk rewrite or migration. Ungrouped, non-repeating tasks retain their existing behavior. Browser preview examples are not automatically imported into the desktop workspace.

```text
Chosen task folder/
  tasks/*.md                     # one document per occurrence
  .dashboard/settings.json       # workspace preferences
  .dashboard/groups.json         # persistent group definitions, including empty groups
  .dashboard/trash/*.md           # Recovery
  .dashboard/conflicts/*.json     # preserved drafts
  .dashboard/transactions/*.json  # normally transient completion recovery journals
```

New optional front-matter fields are `group_id`, `group_name`, `recurrence` (`frequency: weekly`, `weekdays` using Sunday=0 through Saturday=6, `series_id`, and Markdown `template`), `recurrence_previous_id` and `recurrence_next_id`. Filenames remain stable on ordinary edits. New occurrences receive new IDs/files. Unknown task YAML fields/comments, including comments inside repeat settings, survive property updates. Exports retain readable group names, occurrence history and original Markdown.

Shared rules live in `electron/planning.mjs`; both browser preview and desktop use them. Native file operations remain behind the isolated preload API. The installer contains the renderer and Electron modules with `yaml` as the only runtime Node dependency.

## Completion integrity

Before modifying either document, the file repository durably records the intended parent/child Markdown and original parent in a journal. The completed parent is replaced safely and the fully written successor is published exclusively. Reads and writes are serialized. A publication failure rolls back when possible; failed rollback leaves a journal so startup can finish the exact intended transaction without recomputing dates or losing the attempted notes.

Recovery validates document links and filenames, rejects paths outside the task directory, and preserves unexpected external edits for review. A committed cleanup record does not recreate a successor deleted afterwards. This protects an interrupted completion; it is not a general version history or backup system. Recurrence publication requires local hard-link support; the tested Windows workspace uses NTFS. Network/symlink/multi-installation editing remains unvalidated, and the small external check-to-replacement race described in earlier releases remains.

## Verification

- All **52** unit/repository tests pass. These include native group persistence, Markdown serialization, history/export/Recovery, unknown YAML/comments, concurrent requests, failed journal/parent/child writes, rollback failure, four interrupted-write states, external edits, unsafe recovery paths and committed-record cleanup behavior.
- The **production built renderer** passes an isolated integration test against the real Repository for group creation/assignment, recurring completion, new checklist content, history links, restart, export/Recovery and empty-group persistence. This verifies actual disk files rather than browser storage.
- Browser acceptance passes for groups/weekly recurrence, group layout at 320–1500px, the live editor's caret/line geometry, exports, formatting/archive paths and failed-write behavior. Native failures are not counted as passing checks.
- The unpacked app and NSIS installer are built for Windows x64. `scripts/check-release-integrity.cjs` compares every shipped Electron and renderer file with current source/build, checks exclusion of test fixtures/debug bootstrap, and records installer SHA-256 checksums.

## Native launch limitation

The desktop automation helper was unavailable (`native pipe` could not connect; after reset the kernel could not launch its sandbox setup helper). The shell Electron test also failed with the previously documented AppContainer ACL restriction. The prepared isolated stock-runtime fixture was not launched. No Windows policy, ACL, certificate or Electron sandbox setting was changed. A full native-window or install/uninstall acceptance run is therefore not claimed for 1.2.

On this machine, close the existing dashboard and use `Run Dashboard Locally.cmd`, the previously user-confirmed local route through the existing Electron runtime. Its built UI and source backend are now 1.2.0. The standalone installer is `release/VC-Daily-Dashboard-Setup-1.2.0-x64.exe`; its unsigned-app trust restriction remains. Package integrity and file-backed tests do not imply that Windows will trust an unsigned installer.
