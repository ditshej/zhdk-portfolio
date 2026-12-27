/**
 * Park colour tokens (see "Park tokens" in docs/element-library.md).
 * The only place with park hex values; `scene.ts` uses nothing else.
 */
/** The sun and its shadows: one place for direction, strength and the shadow map. */
export const SUN = {
  /** Direction towards the sun (normalised in `scene.ts`); also the shadow camera direction. */
  direction: [-4, 10, 6],
  /** Distance of the light from the origin: far enough that the whole park lies in front of `near`. */
  distance: 40,
  near: 1,
  far: 90,
  intensity: 1.2,
  /** 0 = no shadow, 1 = the sun's light is fully missing in shadow. */
  shadowStrength: 0.65,
  /** Half width of the square shadow camera: just a little more than the park. */
  shadowRadius: 25,
  mapSize: 2048,
  /** Against shadow acne (depth) and peter panning (along the normal). */
  bias: -0.0004,
  normalBias: 0.04,
} as const;

export const PARK = {
  grass: 0xbfe3cc,
  grassDark: 0xa6d4b8,
  /** Page background: the outer ground fades into it. */
  horizon: 0xf6efe4,
  hill: 0xa9dcc0,
  bush: 0x6fb593,
  treeRound: 0x86c9a6,
  treeCone: 0x6fb593,
  trunk: 0xdcb48c,
  path: 0xf0e0c8,
  pondRim: 0x9cc8e8,
  pondWater: 0xb6d8f0,
  pondRing: 0xdcecf8,
  benchSeat: 0xffc2b4,
  benchLeg: 0x2e7d82,
  houseWall: 0xb6d8f0,
  houseTop: 0xdcecf8,
  frame: 0xffffff,
  door: 0x2e7d82,
  knob: 0xd8b24a,
  glass: 0xdcecf8,
  light: 0xffffff,
  flowers: [0xffc2b4, 0xffd59a, 0xb6d8f0, 0xf5a3a3],
} as const;
