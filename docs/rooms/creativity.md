# Feature plan: room "Creativity"

Status: **accepted** (DIT-1064, revision 4; built in DIT-1080).

## Goal

A room in which the ghost stays in place and a sphere turns under it. A path winds around the sphere like a spiral, from the bottom to the top. On the way stand four placeholder panels and two doors.

## Decided

- Room id `creativity`, URL `#/creativity`, title key `room.creativity.title` (EN "Creativity", DE "Kreativität"). House 5 of the entrance garden leads in (`targetRoom` in `src/rooms/entrance/config.ts`).
- Path logic (no DOM, no WebGL) is in `src/core/sphere.ts`; scene, look and UI are in `src/rooms/creativity/`.
- Door at the bottom (start) and door at the top (end) both lead back to the entrance, to the door of house 5.
- Controls: A/D and left/right arrows walk; E/Enter/Space interact; C/Escape cancel. On phones two buttons below the ghost. A tap on a visible element makes the ghost walk there (the shorter way). Rooms read actions, never keys.
- Look: toon / cel (hard light steps, dark outlines, few colours from the element library).
- Glasses (this room only): key G (action `glasses`) and a visible button switch toon and neon (dark room `#0e0820`, glowing things, no post-processing). Leaving the room turns the glasses off. State: `window.__game.state().glasses`.
- Party hat: worn from the moment the ghost enters, only in this room (state `hat`).
- Texts are invented placeholders in DE and EN.

## Non-goals

- Real content for the panels.
- Other looks (pastel, paper, clay were only prototypes).
- Heavy post-processing.
