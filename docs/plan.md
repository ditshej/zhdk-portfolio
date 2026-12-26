# Plan: portfolio game, foundation only

Status: **accepted** (owner's choice on 2026-12-26: repository scaffold, core, DE/EN texts). Rooms, game types and content come in a separate pass by the owner.

## Goal

A technical foundation for a portfolio game (ZHdK application, Bachelor Game Design) on which the rooms are built later.

## Already decided

- **Domain:** `zhdk-portfolio.ditshej.ch`, submitted online.
- **Look:** flat vector, pastel "sky, petrol and coral", variant **3g**. Character: the ghost from ditshej.ch.
- **Element library:** document "Element library · Pastel 3g"; in the repository as `docs/element-library.md`.
- **Tech:** Three.js with TypeScript and Vite. One core; each room is its own module.
- **Language:** German and English.
- **Devices:** desktop and phone.
- **Hosting:** Plesk at Metanet, static site. Deploy only after the owner's go.

## Scope of the foundation

1. Repository scaffold: Vite, TypeScript, Three.js, lint and tests.
2. Core: controls (keyboard, click/touch), interface for room modules, room switching via menu.
3. Texts DE/EN: one translation file per language, language switch.

To test the core there are only two simple placeholder rooms (no design).

## Non-goals (for now)

- Example room (entrance hall with the ghost) and list view: later.
- Rooms, game types, content, glasses: come in the owner's pass.
- Deploy to the server.

## Tasks

- One task for Gimli: scaffold + core + DE/EN texts as one pull request.

---

# Feature plan: entrance garden ("Vorraum", first room)

Status: **accepted** (owner, 2026-12-26, DIT-1032).

## Goal

The first real room of the portfolio game: an open inner garden as the entrance to the projects. The visitor enters through a glass door. Houses stand around the garden; every house door faces the garden and later leads into a project room.

## Decided

- **Tech:** room module `src/rooms/vorraum/` on the foundation (Three.js, TypeScript, iso camera, actions instead of keys).
- **Look:** pastel 3g per `docs/element-library.md` (doors petrol, accents coral, plants `#86c9a6`, floors cream/sand).
- **Layout:**
  - Entrance with a glass door.
  - Centre: round flower bed with a ring path around it.
  - From the ring path one path leads to every house door, plus one path to the entrance. Start: 5 houses → 6 paths.
  - Between the paths: flower meadows with different flowers.
- **Scalable:** houses are a list in a configuration. The layout is computed from it (path angles, position of houses and doors, shape of meadows, garden size). One more house = one more entry, no other code change.
- **Start room:** the Vorraum becomes the start room. It is "temporary": content and houses can change later.
- **Languages DE/EN:** all texts (room title, house names, hints) are translation keys.
- **Devices:** desktop (keyboard, click) and phone (tap).
- **Character:** the ghost (replaces the placeholder cube of the foundation). Camera, controls and doors follow it.
- **House door (while no project rooms exist):** the door stays closed. When the ghost reaches the door, a short hint shows the house name and "Bald geöffnet" (EN: "Opening soon"). The hint disappears when the ghost walks away. Later the door leads into the project room; for this every house has an optional target room field in the configuration.
- **House names:** placeholders "Projekt 1" to "Projekt 5" (EN: "Project 1" to "Project 5") as translation keys. Real names come later in the configuration.
- **Start position:** on first load the ghost already stands in the garden, on the entrance path just behind the glass door, facing the centre. The glass door is visible behind it.
- **Angles:** paths are spaced at equal angles around the centre (60° for 6 paths). The entrance is at the front (towards the camera), the houses in a circle behind it. The garden radius grows with the number of houses so that houses never touch.
- **Border:** a low hedge closes the garden between the houses. No roof (open sky).
- **Flowers:** 3–4 flower types in pastel colours, randomly placed with a fixed seed (same picture on every load). Simple, flat shapes (good performance on phones).
- **Camera:** iso camera as in the foundation. It follows the character when the garden is larger than the screen.
- **Test rooms:** `test-a` and `test-b` stay for tests only, not in the visitor menu (or are removed when no longer needed).

## Non-goals

- Project rooms and their content.
- Glasses (neon mode), cat, puzzles.
- Deploy to the server.

## Acceptance criteria (checked automatically)

- Unit tests (Vitest) for the layout computation: for N = 1, 5, 8, 12 houses there are N+1 paths at equal angles; no two houses overlap; every door faces the centre; the entrance is at the front.
- A configuration with 5 houses gives 6 paths; one more entry gives 7 paths without any other code change.
- Playwright: the Vorraum is the start room; the ghost starts on the entrance path behind the glass door; the character reaches a house door by keyboard and by click/tap; at the door the hint with house name and "Bald geöffnet" appears, the door stays closed and the room does not change; when the ghost walks away, the hint disappears.
- DE/EN: all new texts in both languages (type check).
- CI job `quality` green; the coverage gate also covers the new layout logic in `src/core` (or a folder tested the same way).

## Tasks

- One task for Gimli: Vorraum module with layout logic, configuration, tests, DE/EN, one pull request.
- If it gets too large (> about 300 lines): first layout logic + tests, then rendering. A large pull request also gets a review by Elrond.
