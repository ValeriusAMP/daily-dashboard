# Daily Dashboard · v1.2.0

## Alerts

In the board toolbar, choose the **+** beside the bell and enter a reminder name and date. Check **Repeat monthly** to use that calendar day every month. Shorter months use their last day without changing the original repeat day. Leave **Days to show in advance** blank to show the reminder only from its due date onward.

The toolbar shows **Upcoming**, **Due today**, and **Overdue** reminders in a horizontal strip. Missed reminders stay visible until you mark them **Done**. A monthly reminder advances to its next future occurrence without creating a backlog. Use the bell button (**Manage reminders**) to see, edit, or delete reminders that aren't on the board yet.

Alerts are in-app only. The desktop app stores them independently of the task folder on that device; the browser preview stores them in that browser. They do not sync between the two.

## Fresh checkout

Install Node.js with npm, then run the following from the repository root:

```sh
cd Application
npm ci
npm test
npm run build
npm run dev
```

Open the browser preview at `http://127.0.0.1:5173` on the machine running Vite. From a VPS, forward that port over SSH to view it on your device. The browser preview is for UI development. To use the Electron app with file-backed tasks on Windows, quit the preview and run `npm start` from `Application/`.

## Existing Windows setup

**Open the app:** double-click [Run Dashboard Locally.cmd](Run%20Dashboard%20Locally.cmd).

**Open the browser preview:** double-click [Preview Dashboard.cmd](Preview%20Dashboard.cmd), then visit `http://127.0.0.1:5173`.

## Folder guide

| Location | Contents |
| --- | --- |
| [release/](release/) | Release notes, quick start, notices and installer checksum. The Windows installer is distributed separately from the source checkout. |
| [docs/](docs/) | User guide, architecture, reference assets, preview history and verification screenshots. |
| [Application/](Application/) | Complete working application, dependencies, source, build files and developer tools. |
| [archive/](archive/) | Previous installers and their historical release notes/checksums. |

Your task documents remain in the dedicated folder selected inside the app. They were not moved during project organization.

The `.runtime` and `.npm-cache` folders are retained as hidden maintenance folders. Existing profiles, test vaults and recovery data remain at their original paths. `Application/.runtime` and `Application/release` are local directory links to those existing locations; they do not duplicate the files.

The development launcher is now [Application/Start Dashboard.cmd](Application/Start%20Dashboard.cmd). Developer commands run from `Application/`.

On this machine, continue using **Run Dashboard Locally.cmd** for the established Electron launch. The installer remains unsigned and subject to the existing Windows trust restriction.

[User guide](docs/USER-GUIDE.md) · [Current release notes](release/RELEASE-NOTES.md)
