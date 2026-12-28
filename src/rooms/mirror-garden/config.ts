import type { Point } from '../../core/actions';
import { polylineDist, type ParkLayout, type Tree } from '../../core/garden';
import { boxBlockers, type InfoPoint } from '../../core/infopoints';
import { jettyLanding } from '../../core/jetty';
import type { TranslationKey } from '../../i18n';

/** The mirror garden has its jetty mirrored. */
const MIRRORED = true;

/** Centre of the living room: on the grass south-east of the jetty landing. */
export const ROOM_CENTRE: Point = { x: -1.2, z: 3.3 };
export const RUG = { w: 5.2, d: 5.0 } as const;

export type FurnitureId =
  'tv' | 'shelf' | 'table' | 'sofa' | 'lamp' | 'beanbag';

export interface Furniture extends InfoPoint {
  id: FurnitureId;
  kind: 'furniture';
  /** Accent colour of its card (CSS). */
  color: string;
  title: TranslationKey;
  text: TranslationKey;
}

/** The six pieces of furniture: each is an info point with a large card. */
export const FURNITURE: readonly Furniture[] = [
  {
    id: 'tv',
    kind: 'furniture',
    x: -1.2,
    z: 1.4,
    hx: 0.95,
    hz: 0.3,
    front: { x: 0, z: 1 },
    color: '#2e7d82',
    title: 'mirror.card.tv.title',
    text: 'mirror.card.tv.text',
  },
  {
    id: 'shelf',
    kind: 'furniture',
    x: -3.45,
    z: 3.3,
    hx: 0.3,
    hz: 0.85,
    front: { x: 1, z: 0 },
    color: '#d8b24a',
    title: 'mirror.card.shelf.title',
    text: 'mirror.card.shelf.text',
  },
  {
    id: 'table',
    kind: 'furniture',
    x: -1.2,
    z: 3.2,
    hx: 0.55,
    hz: 0.35,
    color: '#f5a3a3',
    title: 'mirror.card.table.title',
    text: 'mirror.card.table.text',
  },
  {
    id: 'sofa',
    kind: 'furniture',
    x: -1.2,
    z: 5.2,
    hx: 1.15,
    hz: 0.48,
    front: { x: 0, z: -1 },
    color: '#ffc2b4',
    title: 'mirror.card.sofa.title',
    text: 'mirror.card.sofa.text',
  },
  {
    id: 'lamp',
    kind: 'furniture',
    x: 0.9,
    z: 1.3,
    hx: 0.22,
    hz: 0.22,
    color: '#ffd59a',
    title: 'mirror.card.lamp.title',
    text: 'mirror.card.lamp.text',
  },
  {
    id: 'beanbag',
    kind: 'furniture',
    x: 0.9,
    z: 3.5,
    hx: 0.5,
    hz: 0.5,
    color: '#b6d8f0',
    title: 'mirror.card.beanbag.title',
    text: 'mirror.card.beanbag.text',
  },
];

/** Plants of the living room (decoration; they block the way, but are no info points). */
export const PLANTS: readonly Point[] = [
  { x: -3.3, z: 5.4 },
  { x: 1.3, z: 5.4 },
];
const PLANT_RADIUS = 0.3;

/** Sentence of the sign at each mirrored house (by house index): what the house is in the entrance garden. */
export const HOUSE_SIGN_TEXT: readonly TranslationKey[] = [
  'mirror.sign.house1',
  'mirror.sign.house2',
  'mirror.sign.house3',
  'mirror.sign.house4',
  'mirror.sign.house5',
];

export interface Sign extends InfoPoint {
  kind: 'sign';
  /** Text key of the sentence (shown in the text box). */
  text: TranslationKey;
  /** Text key of the word on the board. */
  board: TranslationKey;
}

const SIGN_HALF = 0.22;

/** The welcome sign: on the grass beside the landing of the jetty. */
export function welcomeSign(): Sign {
  const at = jettyLanding(MIRRORED);
  return {
    id: 'welcome',
    kind: 'sign',
    x: at.x - 1.15,
    z: at.z + 0.2,
    hx: SIGN_HALF,
    hz: SIGN_HALF,
    text: 'mirror.sign.welcome',
    board: 'mirror.sign.welcome.board',
  };
}

/** One sign beside the door of each house, on the side that is free grass. */
export function houseSigns(
  layout: ParkLayout,
  free: (p: Point) => boolean,
): Sign[] {
  return layout.houses.map((h) => {
    const len = Math.hypot(h.door.x - h.x, h.door.z - h.z) || 1;
    // Unit vector from the house centre through the door, and its right-hand side.
    const out = { x: (h.door.x - h.x) / len, z: (h.door.z - h.z) / len };
    const side = { x: -out.z, z: out.x };
    const options = [1, -1].flatMap((s) =>
      [1.7, 2.1].map((d) => ({
        x: h.approach.x + side.x * s * d + out.x * 0.3,
        z: h.approach.z + side.z * s * d + out.z * 0.3,
      })),
    );
    const at =
      options.find(
        (p) =>
          free(p) && layout.branches.every((b) => polylineDist(p, b) > 1.1),
      ) ??
      options.find(free) ??
      h.approach;
    return {
      id: `house-${h.index}`,
      kind: 'sign' as const,
      x: at.x,
      z: at.z,
      hx: SIGN_HALF,
      hz: SIGN_HALF,
      text: HOUSE_SIGN_TEXT[h.index] ?? 'mirror.sign.house1',
      board: h.titleKey as TranslationKey,
    };
  });
}

const inRoomZone = (x: number, z: number, margin: number) =>
  Math.abs(x - ROOM_CENTRE.x) <= RUG.w / 2 + margin &&
  Math.abs(z - ROOM_CENTRE.z) <= RUG.d / 2 + margin;

/** The park without what grows where the living room stands (trees, bushes, flowers). */
export function clearRoomZone(layout: ParkLayout): ParkLayout {
  return {
    ...layout,
    trees: layout.trees.filter((t) => !inRoomZone(t.x, t.z, t.r + 0.4)),
    bushes: layout.bushes.filter((b) => !inRoomZone(b.x, b.z, 0.6)),
    flowers: layout.flowers.filter((f) => !inRoomZone(f.x, f.z, 0.3)),
  };
}

/** Circles that block the walker: furniture, plants and the posts of the signs. */
export function blockers(signs: readonly Sign[]): Tree[] {
  return [
    ...FURNITURE.flatMap(boxBlockers),
    ...PLANTS.map((p) => ({ ...p, r: PLANT_RADIUS, round: true })),
    ...signs.flatMap(boxBlockers),
  ];
}
