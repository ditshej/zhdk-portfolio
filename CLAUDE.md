# zhdk-portfolio

Portfolio website for the ZHdK application (Bachelor Game Design). Domain: zhdk-portfolio.ditshej.ch. Plan: `docs/plan.md`.

## Stack and commands

- Stack: Vite, TypeScript (strict), Three.js, npm (`package-lock.json`), ESLint, Prettier 3.10.3, Vitest, Playwright 1.64.1 (pinned).
- Setup once after cloning: `git config core.hooksPath .githooks/base`, then `npm ci`.
- Commands: `npm run dev`, `npm run lint`, `npm run typecheck`, `npm test` (Vitest with coverage, gate 80 % on `src/core` and `src/i18n`), `npm run build`, `npm run audit`, `npm run test:e2e` (`E2E_PORT=<port>` if 4173 is taken by an old preview; Playwright: Chromium, Firefox, WebKit, phone; local only, not in CI).
- Checks of the CI job `quality` (run before every push):
  - `npx --yes prettier@3.10.3 --check .`
  - `shellcheck -S warning .githooks/base/* .claude/hooks/base/post-edit.sh`
  - `python3 -m py_compile .claude/hooks/base/pre-bash.py`
  - `npm ci && npm run lint && npm run typecheck && npm test && npm run build && npm run audit`
- The object format is SHA-256. CI checks out with `ditshej/rig-ci/checkout@v1`, not `actions/checkout`.

## Structure

- `src/core/`: pure logic, no DOM/WebGL (actions, room interface, registry, router, iso helper). Unit-tested.
- `src/app/`: DOM and WebGL glue (game loop, menu, keyboard, entry). Covered by Playwright.
- `src/rooms/<id>/`: one module per room. A room is added only by one line in `src/rooms/index.ts` (registry); the first one is the start room. Rooms read actions (`ActionState`), never keys. `_shared/` holds helpers (placeholder rooms for tests). `entrance` is the start room (landscape park; houses with their `spot` and the park plan in `src/rooms/entrance/config.ts`, layout computed in `src/core/garden.ts`; flat layers have fixed heights in `scene.ts` and flowers never overlap, to avoid z-fighting; a "Projects" button in the top bar (`src/app/projects.ts`) opens a list of the houses (`Room.projects()`); choosing one sets `ActionState.pick` = `house:<n>` (as does a tap on a house), which makes the ghost follow `routeFromTo` via `followRoute` in `src/core/follow.ts`; a tap on the ground uses `walkPath` (A* in `src/core/pathfind.ts`) to walk around obstacles; the camera is `CameraRig` in `src/core/camera.ts` and blends a kept house in and out instead of jumping; on touch devices without a stored choice `src/app/shadow-hint.ts` asks once whether shadows should be on). A house with `targetRoom` in `config.ts` opens that room when the ghost reaches its door (`ctx.goTo`); coming back (`ctx.arrivedFrom`) the ghost stands at that house's `approach`. `hub-optcg` (house 2) is a handheld room: `RoomModule.pixelView` makes `Game` render 160×144 px (10×9 tiles of 16 px, 1 world unit = 1 tile, top-down) scaled by a whole number (`pixelScale`) with `image-rendering: pixelated`; grid, tile path finding and camera clamp are in `src/core/tilegrid.ts`; furniture, people (`HUB_PEOPLE`, one text key `hub.talk.<id>` each) and wall items are data in `src/rooms/hub-optcg/config.ts` (the grid is built from it) and drawn in `art.ts` (4 greys plus checkerboard screentone; only the hat is colour); E/Enter/Space talks to the person in front (`src/core/interact.ts`), a tap walks to them first; the text box is DOM (`src/app/textbox.ts`, `RoomContext.setDialog`, font Press Start 2P, OFL licence in `src/app/fonts/OFL.txt`), the figure stands still while it is open, C/Escape or a tap closes it; the shadow question is not asked in rooms with `RoomModule.shadows: false` (`pixelView` rooms and `creativity`); `hintKey`/`hintTouchKey` give a room its own bottom hint; the canvas has `filter: brightness(1)` in `style.css` (Chromium otherwise paints a dark block under the open text box; e2e test checks it); three coloured spots (`HUB_SPOTS` in `config.ts`: red board on the wall, yellow terminal, blue chest; the only colour besides the hat) first show a sentence in the text box, then a large DOM card (`src/app/card.ts`, `RoomContext.setCard`): E/Enter/Space or a tap on the box goes on, C/Escape, the X button or a tap next to the card closes it; the figure stands still while box or card is open; only the blue card links to https://hub.optcg.ch (`target=_blank`, `rel=noopener`); texts are `hub.spot.<id>.say/title/text`; `RoomModule.exitTo` adds a menu entry out of the room; a room switch releases held keys. `creativity` (house 5) is a sphere room: `src/core/sphere.ts` holds the path logic (spiral, shorter way, items), `src/rooms/creativity/` the scene; the ghost stays, the sphere turns (A/D; two buttons only on touch devices); 4 panels and two doors, both lead back to house 5 of the entrance; own camera via `RoomContext.setCameraPose`; toon look, and the glasses (key G = action `glasses`, button `glasses-toggle`) switch to neon in this room only (off again on leaving, `state().glasses`); the ghost wears the party hat only here (`state().hat`); plan in `docs/rooms/creativity.md`. `test-a`/`test-b` are registered only in dev and the e2e build.
- `mirror-garden` (`src/rooms/mirror-garden/`): the entrance park mirrored left/right at night. `mirrorLayout` in `src/core/mirror.ts` (x and z swapped = left/right for the iso camera; also `lanternSpots`) mirrors the computed layout, `buildPark(layout, look, mirrored)` in `entrance/scene.ts` builds it with the `NIGHT` look from `entrance/palette.ts` (moon light, lit windows/lanterns/fireflies/jetty in `mirror-garden/night.ts`). No door opens, no Projects button, no glasses; the ghost starts at the end of the mirrored jetty (`src/core/jetty.ts`: deck over the pond is walkable); `exitTo` leads back to `entrance`. Both gardens share `src/rooms/entrance/walker.ts` (`createWalker`: keys, taps, routes over land and jetty via `jettyWalkPath`; `createView`: camera keep and fading of hiding houses/trees) and `src/rooms/entrance/jump.ts` (`createJumper`: the jetty, the "Jump" sign (pick `jump-sign`), dwell of about 1 s at the water end or a tap on the sign, arc, splash, veil via `RoomContext.setFade`, then `goTo` the other garden; the dwell only counts after the ghost left the end once, so arriving does not jump back). Coming from the other garden (`ctx.arrivedFrom`) the ghost climbs out of the pond at the jetty end. House 4 has `doorHintKey` in `config.ts` (jetty hint instead of "Opening soon"). Plan: "Feature plan: mirror garden" in `docs/plan.md`.
- `leviathan` (`src/rooms/leviathan/`, house 1 of the entrance, `targetRoom: 'leviathan'`): first project room, a round island/sea room split by a diagonal beach (sunny island, stormy sea, prototype 4 colours in `palette.ts`). Pure logic in `src/core/leviathan.ts` (terrain by the diagonal, `stepFigure`: W/S walk along the heading, A/D only turn; chase camera `stepChase`/`chasePose` behind the figure, it moves closer when an obstacle is in the way; room radius 36). The room sets the camera every frame with `setCameraPose` (perspective, `fov`); `Game` skips the resize when only position/target change. Scene, hut (door = way back, `HUT_DOOR`), trees/rocks (`config.ts`, they block the figure and the camera), boat (appears when the figure is in the sea, `state().boat`) and captain hat (`state().hat`) are in `scene.ts`/`hat.ts`; `exitTo` leads back to `entrance`, where the ghost stands at `approach` of house 1. No tap-to-walk (a tap on the ground is cleared); five touch buttons (`ui.ts`, CSS `.lev-pad`, shown only for `(pointer: coarse)`; they use `RoomContext.holdAction`, where `interact` is a one-shot press; `state().interacts` counts interact presses); the door zoom is a separate step (plan: DIT-1059). Two placeholder spots `island` and `sea` (`SPOTS` in `config.ts`, glowing pillar markers; `spotNear` in `src/core/leviathan.ts`): near one, E/Enter/Space (or the touch interact button) opens the large card (`RoomContext.setCard`, texts `leviathan.spot.<id>.title/text`); C/Escape, X or a tap next to it closes it; the walker stands still while it is open, also for the touch buttons; state has `spots`, `near`, `card`. State also has `angle`, `terrain`, `mood`, `ghost`.
- `src/i18n/`: `en.ts` is the source of keys, `de.ts` must have the same keys (type check). English is the main language (fallback locale); German is the translation. Room titles are keys (`room.<id>.title`).
- URLs, room ids and all identifiers are English and never depend on the locale. Future room ids are English too. The start room is `entrance` (title "Entrance garden"/"Vorraum").
- Active room is in the URL hash (`#/<id>`). Test hook `window.__game` exists only in dev and in the e2e build (`vite build --mode e2e`).
- e2e tests: poll state (`expect.poll` on `window.__game.state()`), no fixed `waitForTimeout` (exception only with a reason in a comment, e.g. screenshots). Long walks: `window.__game.setTimeScale(n)` (sub-steps of at most 0.1 s per frame) and `window.__game.teleport(x, z)`. Both exist only in dev and the e2e build (checked by `src/app/hooks-build.test.ts`). No `test.setTimeout` above the default. Playwright never reuses a running server (`reuseExistingServer: false`), so a server from another worktree cannot answer; if 4173 is taken, set `E2E_PORT` to a free port for this worktree.
- Headless Firefox in the agent container has no WebGL: canvas/tap tests skip there; the app shows a notice instead of crashing.

## Look

- The look (palette 3g, UI, room blocks, glasses) is documented in `docs/element-library.md`. Follow it when building.

## Privacy and test data

- The repository is public. Never commit real personal data (names, addresses, grades, application documents) or secrets.
- Use only invented test data.

## Preview

- `bin/preview` installs (only when `package-lock.json` changed), builds and serves `dist/` on `0.0.0.0:8132` (`vite preview`). `bin/preview --refresh` only installs and builds; a running server shows the new build.
- Ports: preview 8132 (`http://mb-air.tailcf3294.ts.net:8132`), Mailpit 8133, SMTP `127.0.0.1:18133`. The site sends no mails, so the script starts no Mailpit; 8133 stays reserved.

## Deploy and hosting

- Planned: static site on Plesk at Metanet (see `docs/plan.md`). No deployment without an explicit task.

## Merge

Merge: self

## Enforcement

- Hooks and CI come from the rig-enforcement skill (base version 9). Do not edit `.claude/settings.json`, `.claude/hooks/base/`, `.githooks/base/` or `docs/ai-review/base.md`; project rules go into the `project/` folders and `docs/ai-review/project.md`. Only the neutral `security` and `gitleaks` jobs come from `ditshej/rig-ci@v1` (changes go to Galadriel). The project's own `quality` job checks only the repository files so far; once the stack is chosen, it gets the stack's formatter, static analysis, tests with coverage and dependency audit.
- Releases are tags `vX.Y.Z` (semantic versioning). Before tagging, run the AI review from the rig-enforcement skill; the hook blocks the tag without `Status: pass`.
