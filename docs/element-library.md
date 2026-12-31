# Element library · Pastell 3g

This is documentation only. It describes every building block of the game look **3g** ("Sky, Petrol & Coral") in one place. There is no game code here. The stack is still open.

Full page: ![Overview of the whole library](element-library/overview.png)

## Purpose

The library is the reference for building the portfolio game: colours, UI, room blocks, characters and the glasses mode. It comes from a Three.js prototype (HTML + Three.js). Which technology the game uses is not decided.

## Look rules (3g)

- **Walls** and everything that counts as wall are Sky (`#9cc8e8`): stair edges and the lower part of the gallery (gallery front = wall).
- **Floors** stay light: Cream (`#faf1e4`) and Sand (`#f0e0c8`) tiles below.
- **Stair steps** = **gallery floor** = Sand light (`#f3e5d0`).
- **Doors** stand out in Petrol (`#2e7d82`).
- **Railings**, skirting boards and text are dark Petrol (`#1f5c63`).
- **Accents** (carpet, pots, active buttons) are Coral (`#ff9f8f`). Pedestal and bench are light Coral (`#ffc2b4`).
- **Glasses:** the room turns dark (`#0e0820`) and only important things glow in neon. Neon appears only with the glasses.

## 01 Colours

20 colours with name, hex value and use.

![Colour swatches](element-library/colors.png)

| Name              | Hex       | Use                        |
| ----------------- | --------- | -------------------------- |
| Himmel (Sky)      | `#9cc8e8` | Left walls, stair edges    |
| Himmel hell       | `#b6d8f0` | Right walls, gallery front |
| Himmel sehr hell  | `#dcecf8` | Surfaces, hover            |
| Creme             | `#faf1e4` | Floor below (tile A)       |
| Sand              | `#f0e0c8` | Floor below (tile B)       |
| Sand hell         | `#f3e5d0` | Stair steps, gallery floor |
| Petrol            | `#2e7d82` | Doors, main button         |
| Petrol dunkel     | `#1f5c63` | Railings, skirting, text   |
| Petrol hell       | `#d4ebea` | Labels                     |
| Koralle           | `#ff9f8f` | Carpet, pots, active       |
| Koralle hell      | `#ffc2b4` | Pedestal, bench            |
| Koralle sehr hell | `#ffe2da` | Cat hint, background       |
| Holz              | `#dcb48c` | Clock, frames              |
| Pflanze           | `#86c9a6` | Plants                     |
| Katze             | `#ffd59a` | Cat                        |
| Nacht             | `#0e0820` | Glasses: room              |
| Neon Cyan         | `#00e5ff` | Glasses: signposts         |
| Neon Pink         | `#ff4fd8` | Glasses: projects          |
| Neon Gelb         | `#ffcf3f` | Glasses: secrets           |
| Neon Grün         | `#39ff9f` | Glasses: hidden things     |

Further tokens used by the blocks (not shown as swatches in the prototype):

| Name            | Hex       | Use                     |
| --------------- | --------- | ----------------------- |
| Wall cap        | `#eaf5fc` | Wall cover              |
| Frame           | `#ffffff` | Door and window frames  |
| Window          | `#f6fbff` | Window glass            |
| Blush           | `#f5a3a3` | Ghost cheeks            |
| Knob            | `#d8b24a` | Door knob (gold)        |
| Page background | `#f6fafd` | Library page background |
| Ink 2           | `#3f6a74` | Secondary text          |
| Coral ink       | `#5a2a22` | Text on Coral           |

### Projects overlay and shadow hint (entrance garden)

The "Projects" button sits in the top bar (pill, Petrol border, like the menu button). It opens a card on a dimmed Petrol backdrop with one full-width pill button per house. Escape, a tap on the backdrop or the close button close it. The shadow hint on touch devices is a small card below the top bar with two pill buttons ("On" active in Petrol, "No thanks").

### Park tokens (entrance garden)

Defined in one place in code: `src/rooms/entrance/palette.ts`. `scene.ts` uses only these.

| Name       | Hex                                     | Use                                             |
| ---------- | --------------------------------------- | ----------------------------------------------- |
| Grass      | `#bfe3cc`                               | Park ground                                     |
| Grass dark | `#a6d4b8`                               | Outer ground                                    |
| Horizon    | `#f6efe4`                               | Page background; the outer ground fades into it |
| Hill       | `#a9dcc0`                               | Hills                                           |
| Bush       | `#6fb593`                               | Bush ring, cone tree crown                      |
| Tree round | `#86c9a6`                               | Round tree crown                                |
| Trunk      | `#dcb48c`                               | Tree trunks                                     |
| Path       | `#f0e0c8`                               | Paths                                           |
| Pond rim   | `#9cc8e8`                               | Pond edge                                       |
| Pond water | `#b6d8f0`                               | Pond water                                      |
| Pond ring  | `#dcecf8`                               | Slow rings on the pond                          |
| Bench seat | `#ffc2b4`                               | Bench slats (seat, back)                        |
| Bench leg  | `#2e7d82`                               | Bench frame (legs, arms)                        |
| House wall | `#b6d8f0`                               | Houses                                          |
| House top  | `#dcecf8`                               | House roof cap, glass door                      |
| Frame      | `#ffffff`                               | Door and gate frames                            |
| Door       | `#2e7d82`                               | Door leaf                                       |
| Knob       | `#d8b24a`                               | Door knob                                       |
| Flowers    | `#ffc2b4` `#ffd59a` `#b6d8f0` `#f5a3a3` | Four flower species                             |

### Night light (mirror garden)

The mirror garden is the entrance park mirrored left/right (x and z swapped, so the picture flips for the iso camera) and lit as night. The light setting is `NIGHT` in `src/rooms/entrance/palette.ts`; the park colours stay the same, only the light changes. Unlit things (flowers, outer ground, pond rings) are tinted instead.

| Name          | Hex       | Use                                         |
| ------------- | --------- | ------------------------------------------- |
| Night sky     | `#0e1738` | Scene background; the outer ground fades in |
| Night ground  | `#2c4a63` | Outer ground                                |
| Moon          | `#a9bbff` | Direct light (casts the shadows)            |
| Night ambient | `#4a5aa5` | Ambient light                               |
| Flower tint   | `#6a78b8` | Multiplies the flower colours               |
| Pond ring     | `#8fa6d8` | Rings on the pond                           |
| Warm          | `#ffe3a3` | Lanterns, window panes                      |
| Firefly       | `#fff0a0` | Fireflies                                   |

Lanterns (petrol post, warm bulb, soft pool of light on the ground) stand along the main path and beside every door. Windows are warm panes on all walls of every house and fade with the house. No butterflies at night. The jetty and its sign are described below.

### Jetty and "Jump" sign (both gardens)

A wooden jetty (trunk wood `#dcb48c`, `buildJetty` in `src/rooms/entrance/jetty.ts`) leads from the east shore onto the pond: a flat deck 1.4 wide with four piles. The mirror garden has it mirrored (it runs along z). At its water end stands the **"Jump" sign**: a trunk-wood post with a small light board (`#fff8ec`, brown lettering; lit and warm at night) that turns towards the camera. The word is the text key `jetty.jump` (EN "Jump", DE "Spring"). A tap on the sign carries the pick id `jump-sign`. The jump is an arc into the pond with two water rings (pond ring colour), a few droplets and a dark veil (`#0e0820`, `RoomContext.setFade`); the ghost climbs out of the water at the end of the other jetty while the veil clears.

### Glowing sign and living room (mirror garden)

The **glowing sign** (`buildSign` in `src/rooms/mirror-garden/living.ts`) stands at every mirrored house and beside the landing of the jetty: a trunk-wood post, a dark blue board (`#16224f`, warm frame `#ffcf80`, lettering `#ffe6b8`, unlit so it glows) that turns towards the camera, and a soft warm pool of light on the ground. The board shows one word (the house title, or "Welcome"); E/Enter/Space or a tap shows its sentence in the text box. A tap carries the pick id `info:<id>`.

The **living room** under the open sky lies on the grass at the pond: a rug (cream `#f0e0c8`, coral border `#f5a3a3`), TV on a low board, shelf with books, coffee table with snacks, sofa (petrol `#2e7d82`, coral cushions), floor lamp (warm shade, a small point light), beanbag (`#9cc8e8`) and two potted plants. Every piece except the plants is an info point: E/Enter/Space in front of it or a tap opens its large card. Furniture is an obstacle (rows of circles, `boxBlockers`). Outside the handheld view the text box and the card use the same look as in the handheld rooms (Press Start 2P, double frame), larger, above the hint line.

## 02 Typeface

Not decided. The prototype uses DejaVu Sans (and DejaVu Sans Mono for the glasses mode) as a placeholder. The real typeface (for example a round sans) is chosen during planning.

Sizes in the prototype: title 34 bold, room title 22 bold, text 16 regular, small 13 regular, glasses mono 14 with letter spacing.

## 03 UI elements

Room sign, buttons (normal, active, hover, off), main and secondary button, icon buttons, speech bubbles (ghost, cat), hint bar, key hints, labels, progress, dialog, project card and the list view (without the game).

![UI elements](element-library/ui-elements.png)

### Book modal

Large page modal for the book texts, opened with `RoomContext.openBook(id, theme)`. Gap to the screen edge at most 24 px (8 px on phones). Look comes from `data-theme` on `.book` and the variables `--book-gap`, `--book-bg`, `--book-border`, `--book-radius`, `--book-font` (and more) in `src/app/style.css`. Themes: `default` and `leviathan` (parchment, serif). A new room theme is one more `.book[data-theme='<room>']` block. Content blocks (columns, gallery, wide, note) use `src/read/blocks.css`, the same as the reading website.

## 04 Room blocks

15 blocks, each shown alone with the same camera and light as in the game:

1. Floor: Cream / Sand tiles, edge = wall colour
2. Room corner: Sky walls, light cap, skirting dark Petrol
3. Wall with window: white frame, sill
4. Door: Petrol with panels, white frame, gold knob
5. Double door: main entrance and big rooms
6. Stairs: edges = wall (Sky), steps = gallery floor (Sand)
7. Gallery edge: front = wall, floor above Sand, railing dark Petrol
8. Carpet: Coral with white border, leads to the door
9. Project pedestal: light Coral, the picture card turns towards the camera
10. Wall picture: large project image for project rooms
11. Portrait: wooden frame, ghost on Coral ("About me")
12. Plant: Coral pot
13. Clock: wood, hides a key with the glasses
14. Bench: light Coral, feet dark Petrol
15. Floor lamp (new): shade Coral, foot dark Petrol

![Room blocks](element-library/room-blocks.png)

## 05 Characters and objects

Ghost (white, pink cheeks, eyes dark Petrol), ghost waving, ghost with glasses (lenses glow pink), cat (gives hints), glasses and key.

![Characters and objects](element-library/characters.png)

## 06 Glasses

With the glasses the room is dark and only important things glow. One colour per idea:

| Colour | Idea                                          |
| ------ | --------------------------------------------- |
| Cyan   | Signposts (doors)                             |
| Pink   | Projects (pedestals, light dots)              |
| Yellow | Secrets (key, clock)                          |
| Green  | Hidden things (secret door, loose floor tile) |

Which ideas make it into the game is still open. The prototype shows all four. It also shows glasses buttons, scanner labels and a speech bubble.

![Glasses mode](element-library/glasses.png)
