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

---

# Feature plan: mirror garden with living room ("Portfolio-Minigame")

Status: **accepted** (owner, 2026-12-28, DIT-1063).

## Goal

The first real room behind the entrance garden. The visitor does not enter it through a house but changes sides on purpose: over a jetty and a jump into the pond, the ghost reaches the **mirror garden**. There, a cosy living room stands under the open sky (snacks, TV, sofa and so on), in a simple style like ditshej.ch. The mirror garden **explains the garden** and **shows the project**: signs and furniture are info points.

## Decided

- **Way in (entrance garden `entrance`):** a wooden jetty (trunk wood of the park palette) leads from the east side onto the pond. At its end stands a small sign in the style of the signposts with "Jump". When the ghost stands at the jetty end for a short time (about 1 s), or the visitor taps the sign (the ghost walks there), the ghost jumps in an arc into the pond: water rings, splashes, fade out, then switch to `#/mirror-garden`. Nothing else in the park changes; all houses keep their size.
- **House 4 in the entrance garden:** stays a house without a room. Instead of "Opening soon", its door shows a hint to the jetty (e.g. "This door stays shut. Try the jetty at the pond."). New text key, EN/DE.
- **Mirror garden `mirror-garden`:** the same park (same houses, paths, plants, shapes, camera, ground look), mirrored left/right and **at night**: dark blue sky, moonlight with shadows, lanterns along the paths, fireflies, warmly lit windows. The ghost climbs out of the pond at the end of the mirrored jetty. The doors of the mirrored houses do not open.
- **Explaining the garden (signs):** a glowing sign stands at every mirrored house. At the jetty, a welcome sign ("This is the other side. Here the garden explains itself." or similar). A sign is an info point: E/Enter/Space or a tap shows its sentence in the text box (`src/app/textbox.ts`), e.g. what this house is in the entrance garden.
- **Living room under the open sky** at the pond: rug on the grass, sofa, table with snacks, shelf, TV, floor lamp, beanbag (furniture as in prototype proto-4), plus plants from the entrance garden.
- **Info points in the living room** (all six pieces of furniture), each opens a large card (`src/app/card.ts`, as in hub.optcg.ch) with title and text:
  - TV: pitch, what the project is about
  - Shelf: process (sketches, prototypes, decisions)
  - Table with snacks: tech (Three.js, TypeScript, Vite)
  - Sofa: about me
  - Floor lamp: what I learned
  - Beanbag: credits (font, tools, licences)
- **Using an info point:** the ghost stands in front of it and E/Enter/Space, or a tap on the info point (the ghost walks there first). C/Escape, the X button or a tap next to the card closes it. While a text box or card is open, the character does not move. The logic (which info point is "in front of" the ghost) has no DOM and lives in `src/core/` (use or extend the existing `interact.ts`).
- **Back:** the mirror garden also has a jetty with "Jump". The jump leads to the entrance garden; the ghost appears there at the jetty end. Also a menu entry back to the entrance garden (`RoomModule.exitTo`).
- **Hiding:** houses and trees fade out when they hide the ghost (as in the entrance garden).
- **Direct link:** opening `#/mirror-garden` directly starts the ghost at the jetty end.
- **Purpose:** show the project. No game goal, no points.
- **Tech:** own room module `src/rooms/mirror-garden/` on the existing core (Three.js, TypeScript, iso camera, actions instead of keys). Reuse the park build from `src/rooms/entrance/` (no copy of plants and houses); mirroring is a parameter. Jetty, jump and room switch in the entrance garden; logic without DOM/WebGL (detecting the jetty end, jump arc, mirroring points) in `src/core/` with unit tests.
- **Look:** pastel 3g as in `docs/element-library.md`, night light as its own light setting. `docs/element-library.md` gets the jetty, the sign and the night light.
- **Character:** the ghost from the entrance garden. No character customisation.
- **Controls:** WASD/arrows, E/Enter/Space, C/Escape, click/tap to walk. Existing mapping in `src/core/actions.ts`, no new keys.
- **Languages:** all texts (signs, cards, house 4 hint, room title `room.mirror-garden.title`) are translation keys, EN/DE.
- **Content:** placeholder texts first (invented test data). Real content comes later, only in translations or configuration.
- **Prototype:** branch `proto/dit-1063-mirror-garden` (commit `84957ff`, DIT-1068) shows look and flow. It is not merged; the real build starts from `main`.

## Acceptance criteria (checked automatically)

Unit tests (Vitest, gate 80 % in `src/core` stays):

1. Mirroring: a point and the park layout are mirrored left/right correctly; houses, path and pond of the mirror garden lie mirrored to the entrance garden.
2. Jetty: detecting "the ghost stands at the jetty end" (including the dwell time); jump arc from the jetty end into the pond.
3. Info points: the info point in front of the ghost is found; none when the ghost is away or faces the wrong way.
4. `de.ts` has the same keys as `en.ts` (type check).

Browser tests (Playwright, Chromium/Firefox/WebKit/phone; canvas tests in headless Firefox may skip as before):

5. In the entrance garden, walk to the jetty end and wait shortly: the room becomes `mirror-garden`, hash `#/mirror-garden`, the ghost stands at the mirrored jetty end.
6. A tap on the "Jump" sign in the entrance garden: the ghost walks there and jumps, then `mirror-garden`.
7. In the mirror garden, a jump from the jetty leads back to `entrance`, ghost at the jetty end. The menu entry back works the same.
8. Opening `#/mirror-garden` directly: ghost at the jetty end.
9. House 4 in the entrance garden: the door shows the jetty hint, no room switch. Other doors unchanged.
10. Each of the six pieces of furniture: E in front of it opens its card with title; Escape closes it; a tap opens it too (the ghost walks there). The character does not move while the card is open.
11. Signs: E in front of the welcome sign and in front of a house sign shows the sentence in the text box; C closes it.
12. Hiding: when the ghost stands behind a mirrored house, the house becomes transparent (state via `window.__game.state()`).
13. Language DE: room title, sign and card texts are German.
14. Screenshot of the mirror garden at night (desktop and phone) as evidence on the task.

## Tasks (Gimli, one pull request each, in order)

1. **Mirror garden room:** park build with mirror parameter, night light, lanterns, fireflies, windows, hiding, direct link, menu entry back. Criteria 1, 4, 8, 12, 13 (title), 14.
2. **Jetty and jump in both gardens, house 4 hint** (waits for 1). Criteria 2, 5, 6, 7, 9.
3. **Living room, signs and info points** (waits for 2). Criteria 3, 10, 11, 13.

Every pull request over about 300 lines also gets a review by Elrond.

## Non-goals

- Further project rooms.
- Game goal, points, puzzles.
- Glasses (neon mode) in the mirror garden.
- Projects list ("Projects" button) in the mirror garden.
- Real content (comes later, only texts/configuration).
- Deploy to the server.

---

# Feature plan: project room "Leviathan" (first project room)

Status: **accepted** (owner, 2026-12-28, DIT-1059, plan revision 10).

## Goal

The first project room of the portfolio game. A house in the entrance garden (`entrance`) leads into the room "Leviathan". Entering loads the room as its own page, with a door-zoom transition. The room imitates the project "Leviathan": two acts, **island stay** and **high seas**.

## Decided

- **Room id:** `leviathan`, URL `#/leviathan` (English, independent of the locale).
- **Tech:** room module `src/rooms/leviathan/`, one line in `src/rooms/index.ts`. Rooms read actions (`ActionState`), never keys. Pure logic (movement, land/sea, camera, spots) in `src/core/`, with unit tests.
- **Entry:** **house 1** in the entrance garden gets `targetRoom: 'leviathan'` (`src/rooms/entrance/config.ts`). Its title becomes "Leviathan" (instead of "Project 1"/"Projekt 1", key `house.project1.title`), also in the projects list. Its door opens; house 3 stays "Opening soon".
- **Layout:** the room is split roughly diagonally into two halves; the border is a beach. One half is land (act 1, island stay), the other is sea (act 2, high seas). The room has an edge the character cannot leave.
- **Game mode:** third person, free movement.
- **Camera:** behind the character, slightly raised. It turns with the character and follows smoothly (no jumps). It does not pass through obstacles (rocks, trees): when something is in the way, it moves closer to the character.
- **Desktop controls:** W/Arrow up walks forward, S/Arrow down backward, A/D or Arrow left/right turn the character (and with it the camera). E/Enter/Space interact, C/Escape cancel. The actions exist (`src/core/actions.ts`); new is only how the room reads them (turn instead of strafe).
- **Phone controls:** on-screen buttons: forward, backward, turn left, turn right, plus an interact button. They set the same actions as the keyboard. Buttons only: no tap on the ground to walk (unlike the entrance garden). The buttons appear only on touch devices and only in the room `leviathan`.
- **Character:** the ghost wears a captain's hat in this room.
- **Boat:** when the character walks into the sea, a small boat appears under it automatically and it moves on the water by boat. Back on land, the boat disappears automatically.
- **Look:** prototype 4 "two moods" (attachment `4.html` in DIT-1065). Island (act 1) sunny and warm; high seas (act 2) stormy: dark sea, grey clouds, waves. The change of mood lies at the beach.
- **Transition:** **door zoom** (prototype `door.html` in DIT-1082). The camera flies to the door of house 1 and into it, the picture goes dark, the Leviathan room fades in. About 1 second, no white flash. Going back plays the same animation in reverse: out of the dark the camera zooms out of the door, the ghost stands in front of house 1. With `prefers-reduced-motion`: only a short fade, no zoom.
- **Way back:** door **and** menu. At the start point on the island stands a small hut; when the ghost walks in, it goes back to the entrance garden. Also a menu entry "Back to the entrance garden" (`RoomModule.exitTo`, as in `hub-optcg`). Both play the door zoom in reverse; afterwards the ghost stands at the `approach` of house 1 (`ctx.arrivedFrom`).
- **Content in the first step:** **two placeholder spots**, one on the island, one at sea. Near a spot, E/Enter/Space (or the interact button) opens the large card (`RoomContext.setCard`, as in `hub-optcg`) with a placeholder title and text. C/Escape, the X or a tap next to the card closes it; while it is open, the character stands still. Texts: keys `leviathan.spot.<id>.title/text` (`island`, `sea`). Real content replaces them later.
- **Languages:** all texts are translation keys, English main language, German translation (room title `room.leviathan.title`: "Leviathan").
- **Devices:** desktop (keyboard, click) and phone (on-screen buttons).
- **Test data:** invented content only.

## Non-goals

- Further project rooms.
- The real content of the room (texts, images, videos about the project); it replaces the placeholders in a later step.
- On-screen buttons in other rooms (the entrance garden keeps tapping).
- Deploy to the server.

## Risks

- **Camera behind the character** is new in the project (the entrance garden has a fixed oblique view): own camera logic, camera collision, testing on the phone.
- **Door zoom across two rooms:** the animation starts in the entrance garden and ends in the new room. The room switch (`ctx.goTo`) must wait for it without keys getting stuck.
- **Phone performance:** waves and clouds must not lower the frame rate much.

## Acceptance criteria (checked automatically)

Unit tests (Vitest) for `src/core`, browser tests (Playwright, all projects) for the flow.

1. **Entry:** house 1 is called "Leviathan" (DE and EN), also in the projects list. When the ghost walks to the door of house 1 (or house 1 is chosen in the list), the hash becomes `#/leviathan` and `window.__game.state()` reports the room `leviathan`.
2. **Direct link:** `#/leviathan` loads the room directly, without console errors.
3. **Door zoom:** switching there and back runs a transition phase (in the state, e.g. `transition: 'in' | 'out' | null`), 0.8–1.5 s; afterwards it is `null`. No white picture (screenshot of the centre during the phase: dark, not white).
4. **Controls:** W/Arrow up moves the character forward in its facing direction, S backward; A/D turn it (angle in the state changes, position does not). Unit test of the movement logic.
5. **Camera:** the camera stands behind the character (unit test: position from character and angle). It follows smoothly: no jump above a threshold per frame. With an obstacle between character and camera, the distance is smaller (unit test).
6. **Land, beach, sea:** unit test for the diagonal: points on one side are land, on the other sea. The character does not leave the room edge.
7. **Boat:** when the character goes into the sea (by `teleport` or walking), the state reports `boat: true`; back on land `boat: false`.
8. **Captain's hat:** the ghost wears the hat in `leviathan`, not in the entrance garden (object in the scene, in the state or checkable by a test).
9. **Way back by door:** when the ghost walks into the hut at the start point, the room becomes `entrance`; the ghost stands at the `approach` of house 1.
10. **Way back by menu:** in `leviathan` the menu has the entry "Back to the entrance garden" / "Zurück zum Vorraum"; it leads to the entrance garden, the ghost stands in front of house 1.
11. **Placeholder spots:** near the spots `island` and `sea`, E/Enter/Space opens the card with the placeholder text; C/Escape, X and a tap next to it close it. Away from the spots, E does nothing. The character does not move while the card is open.
12. **Phone buttons:** in the project "phone" (touch), five buttons are visible in `leviathan` (forward, backward, left, right, interact); holding one moves or turns the character, the interact button opens the card at a spot. They are not visible on desktop or in the entrance garden. A tap on the ground does not move the character in this room.
13. **Languages:** `de.ts` has the same keys as `en.ts` (type check); all new texts are keys.
14. **Quality:** `npm run lint`, `typecheck`, `test` (coverage gate 80 % in `src/core`), `build`, `audit` green; Firefox without WebGL shows the notice instead of crashing.

## Tasks (Gimli, one pull request each)

1. **Room base:** module `leviathan`, island/beach/sea in the look of prototype 4, ghost with captain's hat, controls (forward/backward/turn), camera behind the character with collision, boat, hut as way back, menu entry, house 1 with `targetRoom` and title "Leviathan". Room switch without animation at first. Criteria 1, 2, 4–10, 13, 14.
2. **Door zoom** there and back, including `prefers-reduced-motion`. Criterion 3. Waits for 1.
3. **Phone buttons** in `leviathan`. Criterion 12. Waits for 1.
4. **Placeholder spots** with the card. Criterion 11. Waits for 1.

Every pull request over about 300 lines also gets a review by Elrond.

---

# Feature plan: room "Reset" (round stone room, 2D from above)

Status: **accepted** (owner, 2026-12-28, DIT-1062, plan revision 8).

## Goal

A new room: a round stone room with torches on the walls, like the first room you enter in an adventure. The character is seen from above. Three companions stand in the room. This plan builds **only the room**. The story (texts, dialogues, puzzles) is content and comes later in its own plan; the owner's Ink story is not finished yet.

## Decided

- **Room id:** `reset`, URL `#/reset` (English, independent of the locale). Title key `room.reset.title` (EN/DE).
- **Entry:** house 3 in the entrance garden gets `targetRoom: 'reset'` (`src/rooms/entrance/config.ts`) and the title "Reset" (`house.project3.title`, also in the projects list). The other houses do not change.
- **Tech:** room module `src/rooms/reset/` on the existing core (Three.js, TypeScript, actions instead of keys). Pure logic (movement in the circle, obstacles, paths, camera) in `src/core/` with unit tests.
- **View:** 2D from above (orthographic camera looking straight down). The room is a real circle.
- **Camera:** follows the character smoothly (no jumps). It stays in the room: outside the wall the screen shows only as much darkness as it needs.
- **Look:** round shapes, no pixel look. Stone floor and stone wall, torches with warm light.
- **Colours:** like prototype 3 "torch night": dark room, warm circles of torch light, no daylight.
- **Display style:** version C "pop-up (layers)": a few large paper layers with soft shadows, the centre lies lower. Calm, easy to read, few parts. Characters and objects are flat paper shapes.
- **Controlled character:** the ghost (as in the entrance garden), seen from above, with the coral ring. As a sign of the cheeky dwarf woman of the story it holds a **small dagger**.
- **Companions**, near the centre of the room, flat paper shapes, no objects:
  - **Aldir**, a half-elf from the north (tall, slim, pointed ears).
  - **the dwarf** (broad, beard).
  - **the halfling** (small, round).
  - They are obstacles: the character walks around them.
- **Room elements:** large round room with a vaulted ceiling; torches symmetric at equal angles (8 places), but **one torch is missing**; a **large passage**, wide enough for a wagon; to its left, high on the wall, a **shaft**, **visible from the start**.
- **Controls:** WASD/arrows move; click/tap on the floor walks there around obstacles (desktop and phone). The wall is a limit; the character never leaves the circle and slides along the wall. E/Enter/Space and C/Escape are wired as actions but show no texts yet (comes with the content).
- **Way back:** walking into the large passage leads back to the entrance garden; the ghost stands at the `approach` of house 3. Also a menu entry back (`RoomModule.exitTo`, as in `hub-optcg`). Escape stays "cancel", not "leave the room".
- **Spots for later:** the three companions, the gap of the missing torch, the shaft and the passage are named spots (position, radius) in `src/rooms/reset/config.ts`, without text: `aldir`, `dwarf`, `halfling`, `missingTorch`, `shaft`, `passage`.
- **No made-up objects:** bow, staff, shield, rug, barrel and crates from the prototypes are not built.
- **Shadow question:** not asked in this room; the light circles are painted, no real shadows.
- **Languages:** all new texts (room title, house title) EN/DE (type check).

## Non-goals

- Story and content: texts, dialogues, voice, awakening scene, puzzles, Ink engine.
- Further rooms (tavern, gold room, dragon), glasses (neon mode).
- Changes to the other houses.
- Deploy to the server.

## Risks

- **Phone performance:** real point lights for the torches are expensive. So the light is painted soft circles (textures/shader), not 8 point lights.
- **Path finding in the circle:** reuse A* from `src/core/pathfind.ts` (grid over the circle), do not build a new one.

## Acceptance criteria (checked automatically)

Unit tests (Vitest, `src/core`, gate 80 %):

1. Movement: a position outside the circle (minus the character radius) is put back on the edge; the character slides along the wall instead of stopping.
2. Obstacles: the character cannot walk into a companion (distance ≥ sum of the radii).
3. Path: a click behind a companion gives a path that crosses no companion and not the wall; a click outside the circle aims at the nearest point inside.
4. Camera: follows the character smoothly; the picture centre is limited so the room edge never comes further into the picture than needed.
5. Config: 8 torch places at equal angles, exactly one empty; the shaft lies left of the passage; all spots lie inside the circle.

Browser tests (Playwright: Chromium, Firefox, WebKit, phone):

6. In the entrance garden, tap house 3 (or choose it in the projects list): the ghost walks to the door, then `#/reset` is active and `window.__game.state()` reports the room `reset`.
7. In the room, holding W/Arrow up moves the character; holding one direction for long, the character stays in the circle (position polled).
8. Click/tap on the floor behind a companion: the character arrives there (polled) without overlapping a companion.
9. Walking into the large passage, and the menu entry back: the room `entrance` is active, the ghost stands in front of house 3.
10. The other houses behave as before.
11. Languages DE/EN: room title "Reset" and house title in both languages; `de.ts` has the same keys as `en.ts` (type check).
12. Screenshot of the room (desktop and phone) on the task: circle, 7 torches with a gap, passage, shaft, three companions, ghost with dagger and coral ring.

Also: CI job `quality` green; `CLAUDE.md` describes the new room briefly (structure section).

## Tasks

One task for Gimli, one pull request (room module, core logic, door of house 3, i18n, tests, `CLAUDE.md`). Over about 300 lines also a review by Elrond.

---

# Feature plan: campfire with shaman, book modal and reading website

Status: **accepted** (owner, 2026-12-29, DIT-1105, plan revision 7).

## Goal

In the room `leviathan`, right at the entry and in front of the player on the left, there is a campfire with a waving shaman. Talking to him opens a large modal that explains the game on several pages. The book modal is general and usable in every room; it takes the style of the room. The owner writes the content as Markdown in a folder in the repository. The same folder is the source of a plain text/image website. The player can switch between game and website at any time.

## Decided

- **Way back website → game:** always to the **place of the page being read**, not the last position. Every page names its place in the game (room + place, e.g. `leviathan` / `shaman`). Every room with books can go to a place by URL (figure stands there, looks at the place). No position is stored in the browser.
- **Folder:** `content/` in the repository, separate from the project docs in `docs/`. One subfolder per book (e.g. `content/shaman/`), one Markdown file per page (order by a number in the file name, e.g. `01-welcome.en.md`), images in the book's `images/` subfolder. The place in the game is in the file's frontmatter.
- **Markdown format:** normal Markdown plus **layout blocks**. A block starts with `::: <name>` and ends with `:::`.
  - `::: columns` … `|||` … `:::`: two (or more) columns side by side, separated by `|||`; stacked on narrow screens (phone).
  - `::: gallery` … `:::`: several images as a grid.
  - `::: wide` … `:::`: image over the full width of the page.
  - `::: note` … `:::`: highlighted box (tip, hint).
  - Outside blocks: normal Markdown (headings, paragraphs, lists, bold/italic, links, full-width images).
  - Unknown block name: content is shown normally, the build prints a warning.
  - Example:

    ```
    content/shaman/01-welcome.en.md
    ---
    room: leviathan
    place: shaman
    title: Welcome
    ---
    # Welcome, traveller

    ::: columns
    ![Campfire](images/fire.png)
    |||
    Sit down by the fire. I will tell you how this world works.
    :::

    ::: note
    Press **E** to talk to people.
    :::
    ```

- **Languages:** English and German, **both required**. Two files per page: `01-welcome.en.md` and `01-welcome.de.md`. If one is missing, the build stops with a clear message (book, page, missing language). The book shows the language chosen in the game (`zhdk-portfolio.locale`). `room` and `place` must be equal in both languages (checked by the build); `title` is per language. Images in `images/` are shared.
- **URL scheme:** static pages under `/read/`.
  - Website: `/read/` (table of contents of all books), `/read/<book>/` (first page), `/read/<book>/<page>/` (page; `<page>` = file name without number and language, e.g. `01-welcome.en.md` → `welcome`).
  - Place in the game: `/#/<room>/<place>`, e.g. `/#/leviathan/shaman`. The router passes the second part as the place; the room puts the figure there. Without a place as before (`/#/leviathan`).
  - URLs do not depend on the locale. Every page contains both languages; a small script shows the stored choice (`zhdk-portfolio.locale`), English without a choice. The website has the same language switcher as the game.
  - Pages are generated as HTML at build time (fast, no WebGL, readable by search engines). Every page has: title, content, back/next, table of contents, button "To the game" → `/#/<room>/<place>` from the frontmatter.
- **Game → website:** a button in the modal ("Read as website") opens the current page at `/read/<book>/<page>/` in the same tab.
- **Campfire and shaman:** next to `START` (`src/rooms/leviathan/config.ts`), front left as seen from the start, in view. Both are obstacles for figure and camera. The shaman waves in a loop (simple animation, look prototype 4). Near + E/Enter/Space (or the touch button "interact") opens the modal, like the spots.
- **Book modal (`src/app/book.ts`):** DOM, only a small margin free around it. Pages back/next with arrow keys/A/D, buttons and swipe; page indicator "2 / 5"; C/Escape and X close it. The figure stands still while it is open. Rooms open it through `RoomContext` (`ctx.openBook(id)`).
- **Style per room:** CSS variables (colours, font, border) and `data-theme` on the modal; the room passes its theme. `leviathan` gets its own theme.
- **One parser for both:** Markdown + blocks are converted to HTML once at build time (pure function in `src/core/`, unit-tested). Modal and website use the same HTML and the same block styles.
- **Content of the shaman book:** **placeholders only** for now. 3 pages (`01-welcome`, `02-controls`, `03-world`) in English and German with placeholder text; together they use all four blocks and 2–3 placeholder images (made by us, no third-party images). The owner replaces the text later.

## Non-goals

- Content for other rooms (the modal is ready, content comes later).
- A CMS or editing in the browser.
- Deploy to the server.
- Storing the last position of the figure.
- Block types beyond the four above.

## Risks

- Markdown → game and website: one parser for both, so both look the same.
- Places by URL: every room with books needs a small extension (start at a named place).
- Two required languages: the build reports a missing file, but not outdated content.
- Own block syntax: errors (e.g. a missing `:::`) must be reported clearly at build time.

## Acceptance criteria (checked automatically)

Content and build

1. `content/shaman/` has 3 pages, each `.en.md` and `.de.md`, with frontmatter `room: leviathan`, `place: shaman`, `title`; images in `content/shaman/images/`.
2. A pure parser in `src/core/` converts Markdown + blocks (`columns` with `|||`, `gallery`, `wide`, `note`) to HTML. Unit tests cover all blocks, normal Markdown, unknown blocks (content normal, warning) and a missing `:::` (error with file and line). Coverage of `src/core` stays ≥ 80 %.
3. `npm run build` stops with a clear message if a language is missing (book, page, language), if `room`/`place` differ between the languages, or if a `:::` is missing. Unit tests check these cases.
4. Raw HTML in the Markdown is not executed (escaped or removed); test for it.

Website `/read/`

5. The build generates `dist/read/index.html` (table of contents), `dist/read/shaman/index.html` (first page) and `dist/read/shaman/<page>/index.html` for every page; they load without WebGL.
6. Every page shows title, content, back/next, a link to the table of contents and the button "To the game" → `/#/leviathan/shaman`.
7. The language follows `zhdk-portfolio.locale` (English without a choice); the switcher changes the language without a URL change and stores the choice. Columns are stacked on the phone viewport.
8. Playwright: open a page, turn pages, switch language, "To the game" leads to `leviathan` with the figure at the shaman (`state()`).

Book modal (general)

9. `RoomContext.openBook(id)` opens the book `id` in any room; margin around it at most about 24 px (desktop) or 8 px (phone).
10. Turning pages with arrow left/right and A/D, with buttons and with swipe; indicator "n / N"; back/next is disabled on the first/last page.
11. C/Escape, X and a tap next to the modal close it. The figure stands still while it is open; held keys are released when it opens.
12. Style per room via `data-theme` and CSS variables; `leviathan` has its own theme, other rooms a default theme. Block styles are the same as on the website.
13. Switching the language with an open book shows the same page in the new language. A room switch closes the book.
14. Button "Read as website" opens `/read/<book>/<page>/` of the current page in the same tab.
15. Test hook: `state()` reports `book: { id, page, pages } | null`.

Leviathan: campfire, shaman, place

16. Campfire and shaman stand front left as seen from `START`, in view at the entry. Both block figure and camera. The fire flickers, the shaman waves in a loop (look prototype 4; `prefers-reduced-motion`: still).
17. Near the shaman, E/Enter/Space or the touch button "interact" opens the book `shaman` on page 1. Far away nothing happens.
18. Router: `/#/<room>/<place>` passes the place to the room; `/#/leviathan/shaman` puts the figure in front of the shaman, looking at him. Without a place and with an unknown place as before (`START`). Unit tests for the router.
19. Existing e2e tests (door zoom, spots, way back) stay green.

General

20. CI job `quality` green; Playwright locally green in all projects (Firefox without WebGL: canvas tests skipped). `CLAUDE.md` and `docs/element-library.md` describe `content/`, the format, `/read/`, `openBook` and the themes.

## Tasks (Gimli, one pull request each, in order)

1. **Content, parser and website `/read/`** (AC 1–7, part of 8 without the figure check): `content/`, parser + checks in `src/core/`, build step (Vite plugin) for book data and static pages, placeholder content, language switcher of the website.
2. **Book modal** (AC 9–15), blocked by 1: `src/app/book.ts`, `RoomContext.openBook`, themes, "Read as website". Tested with a placeholder room (`_shared/`).
3. **Leviathan: campfire, shaman, place by URL** (AC 16–19, rest of 8), blocked by 2.

Each task is probably larger than 300 lines: review by Legolas and Elrond.
