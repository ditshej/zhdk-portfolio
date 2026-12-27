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

---

# Feature plan: project room "hub.optcg.ch"

Status: **accepted** (owner, 2026-12-27, DIT-1061).

## Goal

The first project room of the portfolio game. It shows the project hub.optcg.ch. The visitor enters it through the door of **house no. 2** in the entrance garden (`entrance`).

## Decided

- **Look:** in the style of hub.optcg.ch, manga screentone shading. Everything black and white; only the spots that can be looked at and the straw hat are in colour.
- **Room design:** a card club: wooden floor, 5 tables with players, counter with a barkeeper, wanted posters on the wall, barrels, a ship's wheel. Spots: wanted-poster board (red), terminal at the counter (yellow), chest at the exit (blue).
- **Game mode:** 2D pixel game, top-down view, the visitor walks around. Reminds of card-game titles on the Game Boy Color (genre only, no recreation).
- **Controls:** WASD moves; E/Enter/Space interacts; C/Escape cancels (closes text box or card); click/tap: the character walks there (desktop and phone). Click/tap on a spot or a person: the character walks there and interacts.
- **Character:** the ghost wears a **coloured** straw hat in this room (own pixel art).
- **Tech:** room module `src/rooms/hub-optcg/` on the existing core (Three.js, actions instead of keys). The room is a tile grid (16 px tiles). Pixel textures with sharp pixels (nearest filter). No second framework. Orthographic top-down camera. Pure logic (grid, path finding, camera bounds, interaction) in `src/core/` with unit tests.
- **Languages:** all texts are translation keys (EN/DE).
- **Rights:** own characters and own pixel art. No recreation of an existing game, no protected One Piece graphics or logos (the repository is public). The One Piece reference comes only from own, generic motifs (straw hat, barrel, treasure chest, ship's wheel, wanted-poster shape).
- **Content:** placeholders for now. 3 coloured spots: red "Project" (description, role), yellow "Features", blue "Live link".

## Display: handheld screen

- View like a handheld screen: 160×144 game pixels (10×9 tiles of 16 px), scaled up by an integer factor, sharp pixels. The rest of the window: a calm border.
- 4 grey tones plus screentone for shadows. In colour: only the 3 spots and the straw hat.
- The camera follows the character and stops at the room edge.
- Text box at the bottom with a double frame and a pixel font (own pixel font or a free font with a suitable licence; licence in the repository).

## Exit

- A door at the bottom of the room. When the character walks into it, the game switches to the entrance garden; the ghost stands in front of the door of house no. 2.
- Also a menu entry "Back to the entrance garden" / "Zurück zum Vorraum" with the same result.
- C/Escape only closes the text box or card; it does not leave the room.

## People at the tables

- Players at the tables are obstacles. With E/Enter/Space (character stands next to the person and faces them) or tap, the person says a short placeholder sentence in the text box. Every person has their own sentence.
- The barkeeper behind the counter also says a sentence.

## Coloured spots

- Interaction with a spot: first a sentence in the text box, then a large card opens over the picture: title, picture placeholder, text. The blue card has a link to https://hub.optcg.ch (new tab).
- C/Escape, a close button or a tap next to the card closes it. Then the visitor can walk on.
- While a text box or card is open, the character does not move.

## Acceptance criteria (checked automatically)

Unit tests (Vitest, gate 80 % in `src/core`):

1. Path finding on the grid avoids tables, counter, barrels and walls; an unreachable target gives the nearest free point.
2. The camera view of 10×9 tiles stays inside the room bounds.
3. Interaction finds the person or spot in front of the character (facing direction), otherwise nothing.
4. Every person and every spot has a text key in `en.ts` and `de.ts`.

Browser tests (Playwright, all projects; canvas tests skipped in headless Firefox):

5. In the entrance garden, the door of house no. 2 leads to `#/hub-optcg`; the other houses stay "Opening soon".
6. The projects list with house no. 2 leads the ghost to the door and into the room.
7. In the room: WASD moves the character in 4 directions; a tap on the floor makes it walk there (`state()` shows the position).
8. Players and barkeeper: E in front of the person opens the text box with their sentence; Escape closes it.
9. Each of the 3 spots: interaction shows the text box, then the card; the blue card contains the link `https://hub.optcg.ch` with `target="_blank"` and `rel="noopener"`; Escape closes the card.
10. While a text box or card is open, WASD does not move the character.
11. The exit door and the menu entry both lead to `#/entrance`, with the ghost in front of house no. 2.
12. Switching EN/DE changes text box, card and menu entry.
13. Direct load of `#/hub-optcg` and reload work.
14. The canvas is an integer multiple of 160×144 and the picture is sharp (`image-rendering: pixelated` or equivalent); screenshots desktop and phone on the task.
15. No console errors.

## Tasks (Gimli, one pull request each, in order)

Base: pull request #23 (DIT-1058: projects list, path finding, camera). Task A waits for its merge.

- **A – door and room frame:** a house door with a target room opens the room; return to the house door; menu entry "Back to the entrance garden". Room `hub-optcg` as a tile grid with walls and exit door, pixel camera 160×144, character with straw hat, WASD and tap with grid path finding. Criteria 1, 2, 5, 6, 7, 11, 13, 14, 15.
- **B – card club and people:** pixel art of the furniture with screentone (tables, players, counter, barkeeper, barrels, ship's wheel, wanted posters), text box with pixel font, conversations with players and barkeeper. Criteria 3, 4, 8, 10, 12. Waits for A.
- **C – coloured spots:** the 3 spots with text box and large card, link to hub.optcg.ch, placeholder texts EN/DE. Criteria 4, 9, 10, 12. Waits for B.

## Non-goals

- A playable card game.
- Further project rooms (the other houses stay closed).
- Real content (comes later and only replaces texts and pictures).
- Music and sound.
- Deploy to the server.
