# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## Project

A web app for playing Dungeons & Dragons: it shows battle maps and helps run combat. Several people can open the same party and see each other's changes live.

Working now: accounts by invitation, password reset links, owners, game masters and players of a party, the tree of directories and sheets, live synchronization, a map image with a grid, characters with tokens, character sheets, experience and a library of templates, a bestiary, a spell reference, hidden characters, combat with surprise, animated dice with a shared log, ruler, shapes and labels, follow mode, an MCP endpoint for agents with maps drawn from rooms, walls and doors, saving a party to a file and loading it.

## Commands

Node 24 or newer. Run everything from the repository root.

- `npm run dev`: server on port 3000 and the Vite client on port 5173, which proxies `/api` and `/socket.io` to the server.
- `npm run build`, then `npm start`: the server also serves the built client. `HOST` and `PORT` change the address (`localhost:3000` by default), `DATA_DIR` the data folder (`data/`). `ADMIN_LOGIN` (`admin` by default) and `ADMIN_PASSWORD` set the system user; `ADMIN_PASSWORD_HASH` (made by `npm run hash-password`) replaces the password where it must not be stored in plain text. Without them the first start creates `admin` and prints a random password.
- `npm run typecheck`, `npm run lint`, `npm run format:check` (`npm run format` fixes formatting). `npx vp check` does the three at once.
- `npm test`: all tests. One file: `npm test -- server/src/app.test.ts`; one test: add `-t "part of the name"`.
- Add a dependency to a package with `npm i <name> -w client` (or `server`, `shared`).

## Working on a change

- Interface texts are in Russian; code, tests and this file are in English.
- Put a rule about the party into `shared` (an action or a function next to it), so that the server, the client and MCP share it.
- Ask before committing or pushing: a push to `master` updates the live site. Check a deploy only when asked to.
- Add a change that users notice to `CHANGELOG.md`, in Russian and in their words, without technical details.
- Update this file when a change makes something in it wrong, or when the next agent would need to know it.

A change is ready when:

1. `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` and `npm run build` pass. CI runs them too, and a failure stops the deploy.
2. New logic has tests: pure logic next to it in `shared` or `client`, the server in `server/src/app.test.ts` and `server/src/mcp.test.ts` with real clients on a random port.
3. A change to the interface was tried in a browser: the tests don't render components or the map. Read [docs/browser-check.md](docs/browser-check.md) first: it explains how to fill a party with data and how to click on a canvas.

Never test on the live site: real parties are stored there, and there is no undo.

## Python prototype

`.tmp/python/` is a local desktop prototype (PySide6), kept as a reference: don't change it. It is not in git, so it can be missing in a fresh clone. `.tmp/python/Manual_RU.md` describes its features, `.tmp/python/model.py` its data model and the `.dndparty` archive (a zip with `party.json` and images).

Don't carry over these parts of it:

- All maps on one endless board: moving between them was inconvenient. The new app uses separate sheets.
- A grid step in image pixels: it was confusing. The new app works in feet.
- Undo that restores a snapshot of the whole party: with several users it would erase other people's changes.
- The current turn stored as an index in the initiative order: it jumps to another character when participants change. Store the character's id.
- The character sheet stored as an HTML document: use structured fields.

## Stack

One repository with three TypeScript packages (npm workspaces).

- `client`: React, Vite, the map on canvas via Konva (react-konva).
- `server`: Node.js, Fastify for HTTP and image uploads, Socket.IO for live events, SQLite through Node's built-in `node:sqlite` for data, map images in a folder on disk.
- `shared`: types, the list of actions and the combat logic, used by both sides.

How the packages fit together:

- A change to a party is an `Action`: its schema is in `shared/src/actions.ts`, its effect in `applyAction`. The server validates and applies it, saves the party, raises its revision and broadcasts the action; the client applies the same function to its copy and rejoins if it missed a revision. Clients don't apply their own actions before the server confirms them.
- Random results come only from the server: `rollAction` in `shared/src/actions.ts` turns a client action (a dice roll, initiative) into a `PartyAction` with the results before it is applied and broadcast. `applyAction` must stay deterministic: the author and time come in its context.
- The dice animation (`client/src/dice`) only shows results that are already in the log: the client passes new log entries to `useDiceThrows` when an action arrives, so a new kind of log entry with dice needs a case in `createThrow` and `LogText`. `getFrame` computes the motion backwards from the resting position, so a die always stops on its value.
- Two different things are called a sheet. A sheet of the map is a node of the tree (`node.*`, `map.*`, `sheetId`). A character sheet is `character.sheet` (`shared/src/character-sheet.ts`, actions `sheet.*`, the interface in `client/src/character-sheet`).
- Roles: `canAct` and `getPlayerState` in `shared/src/access.ts` decide what a player may do and see. The server checks `canAct` for every action. Masters get actions as they are. Players get the same action when applying it to their filtered state gives the right result, otherwise a `changes` event with the changed parts of the filtered state (`getPlayerChanges`). The filtered state is different for every player: a character sheet goes only to the player of that character and to masters. A new field with something players must not see has to be filtered in `getPlayerState`, a new action that players may do has to be allowed in `canAct`: everything else is forbidden to them.
- Accounts: `server/src/account-store.ts` (users, sessions), `server/src/member-store.ts` (members of parties, invitations, agent keys), `server/src/account-routes.ts`. Every route under `/api/` needs a session unless it has `isPublic` in its config, and a route of a party calls `getMember` with the needed role. Tokens are stored as hashes. Nobody can restore a forgotten password: the system user makes a link (`password_resets`) for a day and one use, a changed password cancels it. After changing members call `realtime.updateMembers`, or open pages keep their old rights.
- What isn't saved (open sheet, visible area, who follows whom, a token being dragged, the ruler) is the user's `Live` state (`shared/src/live.ts`), sent in the `live` event without a revision. "Show to everyone" is the `show` event.
- Cursors go in the `cursor` event and into `client/src/party/cursor-store.ts`, apart from `Live`, so that a moving mouse redraws only `CursorsLayer` and not the whole page. The server hides a cursor from players on a closed sheet and while a hidden character is dragged. For that the client sends its pending `live` before the cursor. A cursor and the visible area carry the sender's clock, and `motion-track.ts` shows both 120 ms late along a smooth curve: animating towards each new point as it arrives looks jerky, and different delays would pull the cursor away from the map it points at.
- A new field in the party state needs a default in `restorePartyState` (`shared/src/party.ts`), because saved parties don't have it.
- `client/src/party/party-connection.ts` keeps the client's copy of the party. A new kind of change needs an action, its case in `applyAction` and the interface, but no new events.
- The bestiary is `shared/src/bestiary.json`: 334 monsters of the SRD 5.1 in Russian, edited by hand. The numbers come from an open database, the translation is our own, and `bestiary-license.md` next to it names the sources: the license requires it. Import it from `@dnd/shared/bestiary`, not from `@dnd/shared`, and in the client only through `loadBestiary`: it is half a megabyte and loads when needed. A monster becomes an ordinary character, its stat block goes into the notes.
- The spell reference is `shared/src/spells.json`: 319 spells of the SRD 5.1 with parameters and our own Russian names, without descriptions, imported from `@dnd/shared/spells` and loaded through `loadSpells`. Links in it and in the bestiary lead to dnd.su. That site gives no permission to reuse its texts: don't copy them.
- A token shows the portrait of a character, without it the icon (`iconId`), without both the first letter of the name. The icons are from game-icons.net: their names and groups are in `shared/src/icons.ts`, their outlines in `client/src/icons/icon-paths.json`, loaded only when needed through `useIconPath`. To add one, copy the `d` of the white `<path>` from its SVG and name its author in `icons-license.md` next to it: the license requires it. Don't remove or rename ids: saved characters refer to them.
- Colors are variables in `client/src/global.css`; the character sheet redefines them to look like parchment, so don't hard-code colors in its components. The main button of a panel has `data-variant="primary"`, a deleting one `data-variant="danger"`. Headings use Alegreya SC (from `@fontsource`, OFL), everything else the system font. Icons of the panels are in `client/src/icons/panel-icon-paths.ts`, taken from game-icons.net too.
- At 800 px and narrower the tree of sheets and the side panels open over the map: check a change to the layout at 390 px too.
- Map images are files in `DATA_DIR/images`, listed in the `images` table (`server/src/image-store.ts`). Uploads are limited per file, per party and for the whole server, because the disk is shared with the VPN. A player can upload only small ones, for the portrait of an assigned character. Images that no sheet, character or template uses are deleted when the server starts, after a day.
- A party is saved to a zip (`party.json` and `images/`) and loaded from it as a new party: `shared/src/party-file.ts` checks the state, `server/src/party-archive.ts` reads and writes the zip as streams, because memory is limited. A new field in the party state must be added to the schema in `party-file.ts`, or files with it are rejected. One import runs at a time.
- The map camera (`client/src/map/camera.ts`) stores zoom as the image width in screen pixels, so changing the width in feet moves the grid but not the picture. Everything drawn on the map uses feet.
- The map of a sheet is either an uploaded image or a plan (`shared/src/plan.ts`): areas, walls and doors in feet, drawn by `client/src/map/PlanShape.tsx`. Check `map.plan` or `map.image` before using one of them.
- MCP is `/api/parties/:partyId/mcp`, without sessions: `server/src/mcp.ts` creates a server for each request, `server/src/mcp-tools.ts` holds the tools. They change the party through `act` from `server/src/realtime.ts`, the same function the sockets use; several actions in one `act` are applied all or none. Files don't go through MCP: `prepare_image_upload` gives an agent a temporary address (`server/src/upload-tickets.ts`), and the id of the uploaded image goes to `set_map_image`.
- Socket.IO events are typed in `shared/src/protocol.ts`; both the server and the client take their socket types from there.
- Only the client is built. Node runs the server's `.ts` files directly, and `shared` exports its source, so imports need the `.ts` extension and syntax that Node can't strip (enums, parameter properties) is not allowed.
- `createApp` in `server/src/app.ts` builds the server without starting it: tests run it on a random port with real clients.
- The toolchain is [Vite+](https://viteplus.dev) (`vp`): Vite, Vitest, Oxlint and Oxfmt in one `vite-plus` package. Lint, format and test settings are in the root `vite.config.ts`, the build of the client in `client/vite.config.ts`. Import `defineConfig` from `vite-plus` and test functions from `vite-plus/test`, not from `vite` and `vitest`. To update it, run `npx --package=vite-plus@<version> vp migrate --no-interactive --no-hooks --no-agent --no-editor`, which also updates the `vite` alias in `overrides`.
- After `vp check --fix` or `vp lint --fix` read the diff: some fixes change code, not only its style.

## Deployment

A push to `master` that passes the checks is deployed to https://dndtavern.duckdns.org (`.github/workflows/ci.yml`): GitHub builds the image, pushes it to `ghcr.io/dvinyanin/dnd` tagged with the commit hash, and passes the hash over SSH to `/opt/dnd/deploy.sh` on the server. If the new version doesn't become healthy, the script returns the previous one.

- The system user of the live site is `admin`. The hash of its password is in the GitHub secret `ADMIN_PASSWORD_HASH`: a deploy passes it through stdin to `deploy.sh`, which writes it to `/opt/dnd/app.env`. Without the secret the file stays as it is. A new hash signs the system user out everywhere.
- The SSH key in the `DEPLOY_KEY` secret can only run that script.
- The files in `deploy/` are not updated by a deploy: after changing them, copy them to `/opt/dnd` by hand.
- Parties and images are stored in the `dnd_app-data` Docker volume. There are no backups yet.
- The server also runs a VPN and has 1 GB of RAM without swap. Keep the memory limits in `deploy/compose.yml`, don't build on the server, and leave port 80, UDP 443 and other containers and images alone.

## Design

### Sheets

- A party has a tree of directories and sheets. A directory can hold directories and sheets at any depth; a sheet is always a leaf.
- A sheet is one location or one room, with its own map image, grid and tokens.
- A character belongs to the party, and a token places it on a sheet. Moving to another sheet keeps hit points and conditions.
- A character stands on one sheet at a time (`place`). Removing the token from the map keeps the character; the library holds templates, and each use of one creates a new numbered character.

### Scale and grid

- Coordinates and sizes on a sheet are stored in feet, not pixels, so replacing the image with a sharper one moves nothing.
- On upload the user sets the image width in feet; the height follows from the proportions.
- Grid settings per sheet: cell size in feet (5 by default), line thickness, color, opacity, offset.
- For an image with a grid already drawn on it, the user outlines a square of one or more cells, and the scale and offset are calculated from it.
- Tokens and drawings on a sheet are selected, moved and grouped together (`client/src/map/use-object-moves.ts`, `groups.ts`): `selectedIds` holds the ids of both, `groupId` marks the members of a group. Token sizes are limited to the standard D&D ones, drawings scale freely.
- Token positions are the center of the token. Tokens snap to the grid; holding Alt inverts the sheet's snapping setting.
- The ruler measures a straight line, not the number of cells.

### Synchronization

- The server holds the party state. Clients send actions; the server applies each one and broadcasts it to everyone in the party.
- When two people change the same value, the last change wins. Hit points change by a delta, so damage from two people adds up.
- After a reconnect the client receives the full state again.
- Every action is broadcast with its author.
- Undo is postponed (user decision). When it is added, it must revert only the user's own last action.

### Viewing

- Each user switches sheets and moves the camera independently.
- "Show to everyone" opens a sheet for all users once.
- Follow mode: a user picks another user (for example the game master) and sees what they see: the same sheet and the same area of the map. The camera is sent as a center and a visible area in feet, because screens differ in size. Moving the camera or switching the sheet yourself ends following.
- The view (open sheet, camera, who follows whom) is separate from the party state: it is not saved with the party and is not part of undo.

### Access

- An account needs an invitation. Any user can create one to the site, only the owner of a party to that party; a new person registers with the same link. A link works once and for 7 days. The system user from the environment always exists and owns the parties made before accounts.
- The creator of a party is its owner and, by default, a game master. Only the owner invites people, removes them and changes who is a game master, there can be several. The owner can stop being a game master and return.
- A game master sees and changes everything in the party.
- A player sees only open sheets; a new sheet is closed. On an open sheet everything is visible, including exact hit points and notes of opponents (user decision).
- A player controls the characters assigned to them (`playerId`): moves them between open sheets, edits their whole character sheet and fields such as hit points, armor class, experience, conditions, notes, the icon and the portrait. Players also roll dice, use the ruler and roll initiative for their characters in a combat, once: clearing the field by a game master allows another roll. The rest of combat, drawings and maps belong to game masters.
- A game master can hide a character (`hidden`): players get neither it, nor its place in the turn order, nor its movement. Assigned characters can't be hidden.
- Character sheets are seen by their player and the game masters, not by other players.
- Assigned characters are visible to all players, but without a place if they stand on a closed sheet.
- The server must not send players hidden data: hiding it only when drawing leaves it visible in the browser's developer tools.

### Combat

A game master's assistant, not a rules engine: initiative, turns, hit points (temporary ones are spent first), conditions, dice rolls, distance measuring. The game master makes the rules decisions: don't automate hits, saving throws, spells or class features.

Character sheets compute only bonuses. Rolls from a sheet go to the log, and nobody's hit points change by themselves; levels don't rise by themselves either.

Surprise follows the 2014 rules: `surprisedIds` marks participants who skip their first turn, the mark disappears when that turn ends. The game master decides who is surprised.

The list of characters is divided into squads (`shared/src/squads.ts`): by role, or by the custom name in `squad`. Groups made with `groupId` are another thing: they tie tokens and drawings on the map.

Experience is stored per character. After a combat the interface sums `getExperienceReward` of defeated enemies and splits it between the chosen heroes.

`participantIds` of a combat is the turn order. Setting or rolling initiative puts that participant in its place by initiative; dragging in the list changes the order without changing initiative.

### MCP

The server exposes an MCP endpoint, so that an agent can create opponents, run combat and build maps from a description of rooms, walls and doors. Its tools call the same actions as the interface: keep the logic in the actions, not in the client. A new action that a game master would ask an agent to do needs a tool too.

Access is a key in the `Authorization: Bearer` header. A game master creates it in the "Agent" panel; it works for one party and only while they are its game master. Everything an agent does is written to the log as «Агент».

## Order of work

Nothing is planned now.

Postponed: undo, fog of war (a sheet per room partly replaces it) and a built-in map editor.
