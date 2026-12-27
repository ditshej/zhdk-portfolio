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

- **Tech:** room module `src/rooms/entrance/` on the foundation (Three.js, TypeScript, iso camera, actions instead of keys).
- **Look:** pastel 3g per `docs/element-library.md` (doors petrol, accents coral, plants `#86c9a6`, floors cream/sand).
- **Layout (changed 2026-12-27, DIT-1041/DIT-1042: park instead of ring garden, variant C):**
  - A landscape park inside a round ring of bushes, with a glass door in a gap of the ring at the front.
  - A winding main path leads from the glass door through the park. A branch path leaves it for every house door.
  - Pond, hills, groups of trees and benches between the paths; flowers in patches.
  - No flowers on paths, pond, hills, houses or trees, and no two flowers overlap (otherwise flat shapes at the same height flicker, z-fighting). Flat layers lie at fixed, different heights.
- **Start room:** the entrance garden becomes the start room. It is "temporary": content and houses can change later.
- **Languages DE/EN:** all texts (room title, house names, hints) are translation keys.
- **Devices:** desktop (keyboard, click) and phone (tap).
- **Character:** the ghost (replaces the placeholder cube of the foundation). Camera, controls and doors follow it.
- **House door (while no project rooms exist):** the door stays closed. When the ghost reaches the door, a short hint shows the house name and "Bald geöffnet" (EN: "Opening soon"). The hint disappears when the ghost walks away. Later the door leads into the project room; for this every house has an optional target room field in the configuration.
- **House names:** placeholders "Projekt 1" to "Projekt 5" (EN: "Project 1" to "Project 5") as translation keys. Real names come later in the configuration.
- **Start position:** on first load the ghost already stands in the garden, on the path just behind the glass door, facing into the park. The glass door is visible behind it.
- **Border:** a ring of bushes closes the park. The entrance is at the front (towards the camera). No roof (open sky).
- **Flowers:** 3–4 flower types in pastel colours, randomly placed with a fixed seed (same picture on every load), never overlapping. Simple, flat shapes (good performance on phones).
- **Camera:** iso camera as in the foundation. It follows the character when the garden is larger than the screen.
- **Test rooms:** `test-a` and `test-b` stay for tests only, not in the visitor menu (or are removed when no longer needed).

## Non-goals

- Project rooms and their content.
- Glasses (neon mode), cat, puzzles.
- Deploy to the server.

## Acceptance criteria (checked automatically)

- Unit tests (Vitest) for the layout computation: no two houses overlap; every door faces its branch path; the entrance is at the front; no two flowers overlap and none lies on a path, pond, hill, house or tree.
- A configuration with 5 houses gives 5 branch paths; one more entry gives a 6th house with path and door without any other code change.
- Playwright: the entrance garden is the start room; the ghost starts on the entrance path behind the glass door; the character reaches a house door by keyboard and by click/tap; at the door the hint with house name and "Bald geöffnet" appears, the door stays closed and the room does not change; when the ghost walks away, the hint disappears.
- DE/EN: all new texts in both languages (type check).
- CI job `quality` green; the coverage gate also covers the new layout logic in `src/core` (or a folder tested the same way).

## Tasks

- One task for Gimli: entrance module with layout logic, configuration, tests, DE/EN, one pull request.
- If it gets too large (> about 300 lines): first layout logic + tests, then rendering. A large pull request also gets a review by Elrond.
