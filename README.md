# Developer SecondBrain

**One place for a development team's knowledge, work and people.** Docs, boards, a team calendar, 1:1s and everyday tools in a desktop app for macOS and Windows.

Your content is kept as plain Markdown files in folders you choose. There are no accounts and no server: keep a vault on your computer, or in a synced folder your team shares.

![Today: shortcuts to boards and docs, the next seven days and your work](docs/screenshots/today.png)

## Start the day

**Today** shows what needs you: shortcuts to every board and collection, the next seven days with due dates and who is away, your open cards, anything blocked or late, and the pages edited recently.

## Plan the work

**Boards** are kanban boards with coloured columns, assignees, due dates, priorities, tags and checklists. Drag cards between columns, filter by person or tag, and capture a card from anywhere with `⌘⇧N` / `Ctrl+Shift+N`.

![A board with coloured columns and filters by person](docs/screenshots/boards.png)

![A card with its checklist, assignee, due date, priority and tags](docs/screenshots/card.png)

## Write it down

**Docs** are pages grouped in collections, with sub-pages, tables, checklists, code, diagrams and pasted images. Link pages with `[[title]]` and see which pages link back.

![A documentation page with a table, a diagram and a checklist](docs/screenshots/docs.png)

**Search** (`⌘K` / `Ctrl+K`) finds pages and cards by title or text, in one vault or all of them.

![Search results for pages and cards](docs/screenshots/search.png)

## Split it into workspaces

**Whiteboards** are boards with a free canvas for architecture sketches and brainstorming: notes, shapes, images and arrows that follow what they connect. To connect two elements, drag from a dot on the side of one to a dot on the other, or press `A` and click both. Arrows can be straight, curved or with right angles, solid or dashed, with one, two or no arrowheads; drag an arrow to change its shape. Drag around things to select them, and hold `Space` while dragging to move the canvas. Copy, cut and paste work on anything on it, also into another whiteboard, and `Ctrl/⌘+D` duplicates. The download button saves the whole whiteboard as a JPG. Pick the type when you create a board. Everything on it is saved as Markdown too, and syncs like the rest of the vault.

**Collections** keep related boards together, like the ones in Docs. Create one with the + button of the Boards panel, then drag boards into it; drag collections and boards to change their order, which the whole team shares.

**Workspaces** group collections, boards and logins, for example by product or team. Pick one at the top of the Docs, Boards or Passwords panel, or see everything. Nothing moves on disk: the grouping is a list in `_workspaces.md`, shared with the vault. A workspace does not limit who can see what is in it.

## Look after the team

**Calendar** shows who is away, alongside Portuguese public holidays. Drag across days to book, drag a bar to move it, and keep track of vacation days by month, timeline or year.

![Month calendar with the team's time off](docs/screenshots/calendar.png)

**People Follow-up** keeps feedback, 1:1s and reviews for each person: an agenda for the next conversation, action items that stay open until done, and a reminder when a 1:1 is due.

![Feedback about a team member](docs/screenshots/follow-up.png)

Write reviews from a template, with your earlier feedback beside the page.

![A performance review with the feedback to draw on](docs/screenshots/review.png)

> These notes live in the vault. In a shared vault, anyone with access to the folder can read them.

## Share the logins

**Passwords** keeps the team's shared logins together, hidden until you ask, with copy buttons and a password generator.

![A shared login](docs/screenshots/passwords.png)

> Logins are **not encrypted**: they are plain text files in the vault. Only keep there what everyone with access to the folder may read.

## Everyday tools

They run on your computer, so nothing you paste leaves it.

| Tool | What it does |
| --- | --- |
| Base64 viewer | See what is inside a base64 string or data URI, or turn a file into base64 |
| SVG editor | Edit SVG code with a live preview, and save it as SVG or PNG |
| JSON tools | Beautify, minify and find errors by line and column |
| JWT decoder | Read a token, check its expiry and verify the signature |
| Base64 encode / decode | Text to base64 and back |
| HTML encode / decode | Escape text for HTML, or turn entities back into characters |

![SVG editor with a live preview](docs/screenshots/tool-svg.png)

![JSON formatting and checks](docs/screenshots/tool-json.png)

## Make it yours

- **Light and dark**, or follow the system.
- **Turn features on and off** per vault, so each team sees only what it uses.
- **Several vaults**: a personal one and as many shared ones as you need.
- **Recoverable**: deleted items go to the vault's trash, and sync conflicts are shown for you to resolve.

![A board in the dark theme](docs/screenshots/dark.png)

![Settings, where features are turned on and off](docs/screenshots/settings.png)

## Get it

Download the latest version from [Releases](https://github.com/brunoajsilva/developer-second-brain/releases/latest).

| System | File | Updates |
| --- | --- | --- |
| Windows | `DeveloperSecondBrain-Setup-<version>.exe` | Installs updates itself |
| Windows, portable | `secondbrain.exe` | Tells you when there is one |
| macOS, Apple Silicon or Intel | `.dmg` (`arm64` or `x64`) | Tells you when there is one |

Or from a terminal. Windows (PowerShell):

```
irm https://raw.githubusercontent.com/brunoajsilva/developer-second-brain/main/scripts/install.ps1 | iex
```

macOS and Linux (needs Node 22+ and Git):

```
curl -fsSL https://raw.githubusercontent.com/brunoajsilva/developer-second-brain/main/scripts/install.sh | bash
```

**First time on macOS:** the app is not signed with an Apple certificate, so macOS blocks it. Try to open it once, then go to *System Settings → Privacy & Security → Open Anyway*.

## Built with

Electron, React, TypeScript and CodeMirror. To build or change it, see the [development notes](docs/DEVELOPMENT.md).

## License

[MIT](LICENSE) © 2026 Bruno Silva. The open-source packages it bundles keep their own licences, listed in `THIRD_PARTY_NOTICES.txt` inside the app.
