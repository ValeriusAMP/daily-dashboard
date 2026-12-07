# Approved preview history — promoted to version 1.2.0

The user approved these behaviors and requested the new desktop version. They are now included in the production renderer and native Markdown repository. See [current release notes](../../release/RELEASE-NOTES.md) for the current contract and verification limits. The sections below record the earlier browser-preview boundary and review process; they are historical rather than current release instructions.

Scope: groups and weekly recurrence, on top of the live-editing fix approved by the user. This is a browser preview candidate, not a new desktop release. Package version remains 1.1.0; production `dist/`, installer and Electron repository were not rebuilt or changed for these planning features.

Open `http://127.0.0.1:5173` while the preview server is running. To start it later, use `Preview Dashboard.cmd` or `npm run dev`. Browser example tasks are stored separately from the desktop Markdown folder.

## Groups and recurring tasks to review

1. Use **New group** below the board headline to create “Stakeholder Engagement.” An empty group remains in the filter. Tasks created while that group is selected inherit it.
2. Assign an existing task using **Group** in its editor. The same picker can create a group. Each card's group label filters the board; **All groups** / **Clear filter** restores the whole board. Filtering also applies to search, Archive and Recovery, while archive JSON exports continue to include the full archive.
3. Each card moves and archives independently. Empty groups survive archiving and export. Group names must be nonempty, no longer than 80 characters and unique regardless of case.
4. On an unfinished task, open **Repeat → Does not repeat**, choose weekday(s), a current deadline and reusable starting content. Existing checklist lines are offered as a starting point, without copying occurrence-specific notes. The template is editable Markdown.
5. Moving the task to **Done**, by dragging or through its status property, saves the finished occurrence and its next occurrence together. The new task keeps the title, priority and group, starts in To do, and contains the reusable template with unchecked items. The finished task stays in Done with its own notes, deadline and checkbox states.
6. A successful completion offers **Open next occurrence** inside the finished task. Archiving alone never triggers repetition. Reopening and finishing an old occurrence does not create another successor. Editing historical notes never replaces notes on a successor.
7. The next deadline is the next selected weekday strictly after both the current occurrence's deadline and the local completion date. Early completion does not pull the schedule forward; late completion skips missed dates. There are no background timers or automatic piles of overdue occurrences.
8. Edit future repeat settings, including **Stop repeating**, on the current open occurrence. Finished occurrences retain their historical settings and link to the next task.

### Preview storage boundary

Preview group definitions live in browser settings; task records contain `group_id`, weekly schedule/template/series identity, and previous/next occurrence links. The full task array is saved in one localStorage write before the UI advances, so a quota failure cannot commit only half of a completion. Returned records are copies. JSON exports include a readable group name and recurrence/history fields.

These planning controls are exposed in the browser preview only. They do not access the user's task folder, create group folders, migrate task files or claim native Markdown persistence. Promoting this candidate to a desktop release requires implementing and verifying the same rules in the file repository, including a recoverable multi-file completion transaction. That work follows preview feedback.

### Validation

All **35** unit tests pass, including weekday/calendar boundaries, early/late completion, note/template separation, nested checkbox resetting, fenced code preservation, series chaining, duplicate protection, stopping repeat and invalid/stale updates.

### Group layout correction awaiting review

Removed negative spacing that put group labels inside the card-opening button's click area. Group labels now have separate marker/text elements, bounded widths and normal wrapping. The group filter has a stable selector width that can shrink to the available space; its actions wrap onto separate rows. Narrow cards stack deadlines below their titles so long titles remain readable.

`scripts/check-group-layout.cjs` exercises repeated creation from the toolbar and editor, long/unbroken/Chinese names, all/group/ungrouped/empty filters, search and archive rows, editor resizing and both themes between 320px and 1500px. It asserts that controls do not overlap, badge text stays inside cards, titles retain usable width and the page does not overflow. Planning/recurrence, live editing, core board and formatting/archive regressions pass. This remains a browser preview; no desktop build or installer was produced for this correction.

`scripts/check-planning.cjs` covers real browser flows for group creation, inheritance and assignment from the editor, persistent empty groups, case-insensitive duplicate rejection, badges/filtering, independent moves/archive, weekday validation, fresh successor generation, historical notes/export, repeat cancellation, reload, failed-write atomicity and dark/light/narrow layouts. The editor, core board, formatting/archive, export and file-backed renderer regression checks also pass. Screenshots are in `screenshots/planning-*.png`.

## Approved live-editing foundation retained

- Single-click places the caret in the formatted text. Headings, bold/italic text, lists and checkboxes remain formatted while editing.
- Enter continues checklist, bullet, numbered and nested items on the next actual editor line. An empty list item exits with one Enter.
- Double-click reveals Markdown for that paragraph/heading/list line or table/code block. Escape returns it to formatted text. Clicking outside the revealed block also ends its syntax view.
- The existing Source button continues to expose the entire Markdown body.
- Formatting commands, shortcuts, context menus, checkboxes, autosave and source roundtrips retain ordinary Markdown content.

## Live-editing implementation and validation

The former preview replaced entire blocks (including line breaks) with rendered HTML, then replaced them again on cursor entry. The candidate uses CodeMirror's native editable lines, hides punctuation using inline decorations and replaces list markers with small inline widgets. Ordinary selection changes do not swap whole paragraphs or lists out of the DOM.

`scripts/check-live-editing.cjs` tests actual live mode, document positions and caret/line geometry: Enter before typing, typing on the new row, blank-item exit, nested/checked continuation, click placement in a later item, formatting on click, double-click/Escape, checkbox toggling, table/code/formatting roundtrips, autosave and wrapped/narrow text. The existing 28 unit tests, core UI, refinement UI and file-backed renderer checks also pass. No installer/native launch was performed for this candidate.

Review this preview before preparing any subsequent desktop build or release.
