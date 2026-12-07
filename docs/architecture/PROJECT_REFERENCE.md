# Daily Task Dashboard — Product and Architecture Reference

Date: 2026-11-06  
Stage: Product definition and architecture planning; application implementation has not started.

## 1. Purpose

Build a simple Windows desktop application that makes a folder of local Markdown task files easy to read, edit, and organize visually. The user owns the files and can read them outside the application.

The architectural inspiration is an Obsidian-style local vault: ordinary files hold the content, and software provides a useful interface over them. The interaction references are the three screenshots in `Reference Assets/`, which show a task board and a note editor alongside it. This project is substantially narrower than a full note-taking or project-management platform.

This document records the agreed product behavior and explains the proposed architecture. Sections marked **Proposed** describe implementation recommendations, not additional user-approved requirements. They can be revised before development.

## 2. Confirmed requirements

### Platform and storage

- The first version is a Windows desktop app.
- The user selects a dedicated local folder for task documents.
- Task content is stored as Markdown and remains readable in another editor.
- The board persists across application restarts and across days.
- “Daily” describes the intended usage, not a daily reset or a separate board for each date.

### Board structure

The board has three status columns and three priority rows, creating nine spaces for cards:

| Priority | To do | Doing | Done |
| --- | --- | --- | --- |
| High | Task cards | Task cards | Task cards |
| Medium | Task cards | Task cards | Task cards |
| Low | Task cards | Task cards | Task cards |

Each task belongs to one status and one priority. Dragging horizontally changes its status; dragging vertically changes its priority. A diagonal move changes both. Cards can also be reordered within the same space.

A card displays its title and, when set, a deadline on the right. Deadlines distinguish tasks due today and overdue tasks. Card ordering remains manual; deadlines do not automatically rearrange the board.

### Task editor

Clicking a card opens its document in a side panel while keeping the board available. The editor can expand for longer writing.

The writing experience is live Markdown preview: formatting appears while editing, with Markdown syntax accessible around the cursor. A source-mode toggle provides direct access to the Markdown text.

The first version supports:

- Headings.
- Bold and italic text.
- Ordered and unordered lists.
- Nested checklists.
- Links.
- Block quotes.
- Inline code and fenced code blocks.
- Tables.

A card can represent a broad subject or project and contain several checklist items, as shown by the “AI Projects” reference. Checklist items remain part of that document. They are not independent board cards, and checking them does not automatically mark the parent card Done.

### Deadlines

Deadlines are optional calendar dates. The first version does not include due times, desktop reminders, or notification scheduling.

### Search and archive

Search covers task titles and Markdown contents. Completed tasks can be manually archived to keep the active board manageable. Archived tasks can be found and restored later. Moving a task to Done does not automatically archive it.

### Basic recovery

The application should save safely, support recovery of deleted tasks, and preserve work when an external file edit conflicts with an unsaved application edit. A browsable version-history interface is outside the agreed first version.

## 3. Boundaries for the first version

The agreed scope does not include accounts, a cloud backend, collaboration, automatic sync, daily resets, separate daily boards, notifications, or a separate Today/backlog workflow.

Image paste/upload, attachment management, Obsidian-style `[[note links]]`, backlinks, and embedded notes were not selected for the first version. Standard Markdown links are included. Full Obsidian syntax and plugin compatibility are not promised.

Search and archive are included; dedicated deadline and priority filter controls were not selected.

Branding, colors, typography, logo integration, and final visual design are deferred. The user intends to bring the HTML designer skill and personal design templates into a later phase. The reference screenshots establish interaction ideas, not a final visual specification.

## 4. Architectural direction

### Files are the source of truth — Proposed

Use one `.md` file per task. Store the task's board properties in YAML front matter at the top of that same file, followed by the Markdown body.

This keeps the task's content and organization together. A drag changes properties in the document; editing the note changes its body. The board is reconstructed by reading these documents, rather than relying on a separate database containing the only copy of the task information.

Any in-memory search or board index is derived data that can be rebuilt. Application preferences, such as editor-panel width, belong in a small separate settings file and should not be mixed into task content.

### Application layers — Proposed

| Layer | Responsibility |
| --- | --- |
| Desktop shell | Open the application window, select a task folder, and expose narrowly scoped local-file operations. |
| Board interface | Render the nine spaces, create and open cards, handle drag-and-drop, and display deadlines. |
| Markdown editor | Provide live preview and source editing while preserving Markdown content. |
| Task operations | Coordinate task creation, property updates, ordering, archive, restoration, and deletion. |
| File repository | Parse task files, validate properties, save safely, watch for outside changes, and protect against conflicts. |
| Derived index | Supply board state and title/content search from the current files. |

The interface should call task operations rather than write files directly. This gives dragging, editor changes, and archive actions a shared saving and conflict-handling path.

The desktop shell is a packaging and filesystem boundary, not a remote server. Normal use should work offline with no hosted service dependency.

### Framework choice remains open

No desktop framework, UI framework, Markdown editor library, package manager, or build tooling has been selected. Those choices should be made during technical planning after checking live-preview behavior, Windows packaging, filesystem support, and maintenance complexity.

This reference establishes the architecture without prematurely committing to a specific stack.

## 5. Task file contract — Proposed

An illustrative file could look like this:

```markdown
---
schema_version: 1
id: "b2845026-26ec-4f49-a0a0-92586f0d43a9"
title: "Review project notes"
status: "todo"
priority: "high"
due: "2026-11-10"
order: 1000
archived: false
---

## Objective

Review the current notes and identify **next actions**.

- [ ] Read the draft
- [ ] Collect open questions
  - [ ] Check the implementation assumptions

## Notes

Write ordinary Markdown here.
```

| Property | Purpose |
| --- | --- |
| `schema_version` | Identifies the metadata format so future changes can be handled deliberately. |
| `id` | Stable task identity, independent of its title or filename. |
| `title` | Display name on the card and in the editor. |
| `status` | One of `todo`, `doing`, or `done`. |
| `priority` | One of `high`, `medium`, or `low`. |
| `due` | Optional date in `YYYY-MM-DD` format; omit when no deadline is set. |
| `order` | Manual position within a status/priority space. |
| `archived` | Whether the task is excluded from the active board. |

This is a proposed contract, not a finalized schema. In particular, ordering representation and filename conventions need to be settled before implementation.

Keep title metadata separate from body headings so users can structure their notes freely. A stable task ID prevents a renamed title from being mistaken for a newly created task.

Preserve unknown metadata fields and unrelated body text when updating a property. Moving a card should not reformat the entire note or discard information added by another editor.

### Illustrative folder layout

```text
Chosen Task Folder/
  tasks/
    review-project-notes--b2845026.md
    prepare-weekly-review--9d372ac1.md
  .dashboard/
    settings.json
    trash/
    conflicts/
```

This layout separates active documents from application support files. Archived documents could remain in `tasks/` with `archived: true`, keeping their paths stable. Deleted documents would move to the recovery area instead of being permanently removed immediately.

Ordinary Markdown files without recognized task metadata should not silently become cards or be rewritten. A later technical specification must define how the app reports invalid or incomplete task files and whether explicit import is supported.

## 6. Data flow and behavior — Proposed

### Open a folder

1. The user chooses the dedicated task folder.
2. The file repository discovers recognized task documents and parses their metadata and bodies.
3. The application builds an in-memory task collection and search index.
4. Non-archived tasks appear in the correct board spaces and saved order.
5. A file watcher monitors changes made outside the app.

Malformed files should be reported individually without preventing valid tasks from loading. Opening a folder should not automatically rewrite all its documents.

### Create a task

Creating from a board space should inherit that space's status and priority. The app assigns a stable ID, obtains a title, and writes a new Markdown document. It must avoid overwriting an existing file with the same name.

### Move or reorder a card

The interface updates the task through the task-operation layer. The repository saves the relevant status, priority, and ordering metadata. The body remains unchanged. A failed save must be visible and must not leave the interface presenting an unsaved move as durable.

### Edit a task

The side panel edits the task title, deadline, properties, and Markdown body. Debounced autosave is the proposed interaction, with a visible saving/saved/error state. Switching cards or closing the app must not silently discard pending edits.

The metadata should normally appear as editable properties above the document rather than cluttering the writing surface. The exact scope of source mode—body only or the entire file including front matter—remains a technical-planning decision.

### Read deadline state

Treat deadlines as calendar dates rather than UTC timestamps. Compare them with the computer's current local date to determine due-today and overdue state. Refresh date indicators when the day changes or the application resumes.

Proposed behavior: completed and archived tasks retain their deadline but do not receive an active overdue warning. No deadline means no deadline badge.

### Search and archive

Search should provide access to matching titles and body content. Keep an explicit archive view so archived material remains discoverable without cluttering the active board. Restoring a task should return it to its saved status and priority.

### Delete and restore

Deletion should move a document to the app's recovery area. Restoration must avoid overwriting another document if its original filename has since been reused. Permanent deletion and any automatic cleanup policy require an explicit specification; do not assume a retention period.

## 7. Save integrity and external editing — Proposed

### Safe writes

Use a temporary file and a platform-appropriate atomic replacement where supported, rather than truncating the original file before the replacement is ready. Serialize writes for the same task so a delayed autosave cannot overwrite a newer change.

Surface permission failures, unavailable folders, and full-disk errors. Keep the unsaved content available for retry or copying. Do not show a successful save until the filesystem operation succeeds.

### External changes

The watcher should detect edits, additions, renames, and deletions in the task area. Distinguish the app's own writes from external modifications to avoid update loops.

If the user has no pending local edits, reload the changed task and update its card, editor, and search entry. If unsaved local work exists, preserve both versions and present a conflict state. The first version need not implement an automatic merge, but it must not silently choose one version and discard the other.

Before committing a write, check whether the file changed since it was read. A watcher alone is insufficient protection because its notification may arrive after an autosave begins. External deletion while a note is being edited also requires recovery handling.

### Recovery limitations

Recoverable deletion and conflict copies are basic safety features, not a complete backup system. The first version does not include historical snapshots or a version-history browser. Recovery files must remain outside the normal task scan so they do not appear as duplicate cards.

## 8. Verification targets

Before calling the first version complete, verify these user-visible scenarios:

- Create a task in each board space; restart the app and confirm its content and position persist.
- Drag between columns, between priority rows, diagonally, and within one space; verify the saved properties and order.
- Open and expand a card; edit supported Markdown and nested checklists; switch modes without losing content.
- Set, change, and clear deadlines; check due-today, overdue, day rollover, and local-date behavior.
- Search for text in titles and bodies, including edited content.
- Archive a completed task, restart, locate it in the archive, and restore it.
- Delete and recover a task without overwriting another file.
- Edit a task externally while the app is idle and while it has unsaved edits; ensure no silent data loss.
- Handle external file rename or deletion and malformed metadata without losing valid tasks.
- Simulate a failed write and ensure the app retains unsaved work and reports the failure.
- Open the task documents in a plain text editor and confirm they remain understandable Markdown.
- Confirm moving a card preserves its document body and unknown metadata.

Tests should focus on persistence, Markdown round trips, task movement, and conflict protection. Visual acceptance and branding checks belong to the later design phase.

## 9. Decisions to settle before implementation

The product choices above are confirmed. The following details remain open deliberately:

1. Desktop framework, UI framework, editor component, and Windows packaging approach.
2. Final metadata schema, filename convention, folder layout, and ordering strategy.
3. Exact autosave timing, close-with-unsaved-work behavior, and conflict resolution interface.
4. Whether source mode exposes only the Markdown body or the complete file.
5. New-task title behavior, generic Add-button defaults, and search presentation.
6. Archive search behavior, recovery interface, and any permanent-deletion controls.
7. Handling of unrecognized Markdown files, incomplete metadata, and duplicate task IDs.
8. Whether to support multiple windows or restrict the first version to one open instance per task folder.

These are the inputs to the next technical-planning task. They are not instructions to begin building now. Final cosmetic design remains a separate later step using the user's preferred design skill and templates.
