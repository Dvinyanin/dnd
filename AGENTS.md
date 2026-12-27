# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## Project

A web app for playing Dungeons & Dragons: it shows battle maps and helps run combat. Several people can open the same party and see each other's changes live.

There is no app code yet, only the Python prototype. When the project is scaffolded, add the build, lint and test commands (including how to run a single test) here and remove this paragraph.

## Python prototype

`.tmp/python/` is a local desktop prototype (PySide6), kept as a reference: don't change it. It is not in git, so it can be missing in a fresh clone. `.tmp/python/Manual_RU.md` describes its features, `.tmp/python/model.py` its data model and the `.dndparty` archive (a zip with `party.json` and images).

Don't carry over these parts of it:

- All maps on one endless board: moving between them was inconvenient. The new app uses separate sheets.
- A grid step in image pixels: it was confusing. The new app works in feet.
- Undo that restores a snapshot of the whole party: with several users it would erase other people's changes.
- The current turn stored as an index in the initiative order: it jumps to another character when participants change. Store the character's id.
- The character sheet stored as an HTML document: use structured fields.

## Stack

One repository with three TypeScript packages:

- `client`: React, Vite, the map on canvas via Konva (react-konva).
- `server`: Node.js, Fastify for HTTP and image uploads, Socket.IO for live events, SQLite (better-sqlite3) for data, map images in a folder on disk.
- `shared`: types, the list of actions and the combat logic, used by both sides.

## Design

### Sheets

- A party has a tree of directories and sheets. A directory can hold directories and sheets at any depth; a sheet is always a leaf.
- A sheet is one location or one room, with its own map image, grid and tokens.
- A character belongs to the party, and a token places it on a sheet. Moving to another sheet keeps hit points and conditions.

### Scale and grid

- Coordinates and sizes on a sheet are stored in feet, not pixels, so replacing the image with a sharper one moves nothing.
- On upload the user sets the image width in feet; the height follows from the proportions.
- Grid settings per sheet: cell size in feet (5 by default), line thickness, color, opacity, offset.
- For an image with a grid already drawn on it, the user outlines one cell and the scale is calculated from it.

### Synchronization

- The server holds the party state. Clients send actions; the server applies each one and broadcasts it to everyone in the party.
- When two people change the same value, the last change wins. Hit points change by a delta, so damage from two people adds up.
- After a reconnect the client receives the full state again.
- Undo reverts only the user's own last action, so every action needs an inverse.
- Every action records its author.

### Viewing

- Each user switches sheets and moves the camera independently.
- "Show to everyone" opens a sheet for all users once.
- Follow mode: a user picks another user (for example the game master) and sees what they see: the same sheet and the same area of the map. The camera is sent as a center and a visible area in feet, because screens differ in size. Moving the camera or switching the sheet yourself ends following.
- The view (open sheet, camera, who follows whom) is separate from the party state: it is not saved with the party and is not part of undo.

### Access

- For now anyone with the party link has full game master rights.
- When player roles are added, the server must not send players hidden data (hidden tokens, exact hit points, areas under fog): hiding it only when drawing leaves it visible in the browser's developer tools.

### Combat

A game master's assistant, not a rules engine: initiative, turns, hit points (temporary ones are spent first), conditions, dice rolls, distance measuring. The game master makes the rules decisions: don't automate hits, saving throws, spells or class features.

### MCP

The server exposes an MCP endpoint, so that an agent can create opponents, run combat and build maps from a description of rooms, walls and doors. Its tools call the same actions as the interface: keep the logic in the actions, not in the client.

## Order of work

1. Party by link, the sheet tree, map image and grid in feet, tokens, synchronization, undo, follow mode.
2. Combat.
3. Dice with a shared log, ruler and area shapes.
4. Character sheets.
5. Player roles and permissions.
6. MCP and maps built by an agent.

Postponed: fog of war (a sheet per room partly replaces it) and a built-in map editor.
