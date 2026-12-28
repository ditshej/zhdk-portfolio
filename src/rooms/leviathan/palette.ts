/** Colours of prototype 4 "Two moods": the island is sunny, the high sea stormy. */

export interface Look {
  sky: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  sun: number;
  hemi: number;
  sea: number;
  /** Height of the waves. */
  amp: number;
}

export const SUNNY: Look = {
  sky: 0xbfe6f8,
  fog: 0xe8f4f8,
  fogNear: 30,
  fogFar: 120,
  sun: 1.8,
  hemi: 0.95,
  sea: 0x3fb8c8,
  amp: 0.1,
};

export const STORM: Look = {
  sky: 0x76808a,
  fog: 0x7c868c,
  fogNear: 8,
  fogFar: 70,
  sun: 0.8,
  hemi: 0.85,
  sea: 0x3f6672,
  amp: 0.9,
};

export const COLORS = {
  grass: 0xa9dcb0,
  sand: 0xf3e5c0,
  trunk: 0xb78a5c,
  leaf: 0x7ccf8e,
  leaf2: 0x5fb87a,
  rock: 0xb8bec2,
  hull: 0xe8d8b8,
  rim: 0x2c4650,
  hat: 0x1f3a5c,
  sunColor: 0xfff2d0,
  hemiSky: 0xdcecf8,
  hemiGround: 0xf0e0c8,
  cloudSunny: 0xffffff,
  cloudStorm: 0x58616a,
  hut: 0xf0e0c8,
  roof: 0xff9f8f,
  door: 0x5a2a22,
} as const;

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Mixes two 0xRRGGBB colours. */
export function lerpColor(a: number, b: number, t: number): number {
  const ch = (shift: number) =>
    Math.round(lerp((a >> shift) & 255, (b >> shift) & 255, t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Look between sunny (0) and stormy (1). */
export function lookAt(mood: number): Look {
  const t = Math.min(1, Math.max(0, mood));
  return {
    sky: lerpColor(SUNNY.sky, STORM.sky, t),
    fog: lerpColor(SUNNY.fog, STORM.fog, t),
    fogNear: lerp(SUNNY.fogNear, STORM.fogNear, t),
    fogFar: lerp(SUNNY.fogFar, STORM.fogFar, t),
    sun: lerp(SUNNY.sun, STORM.sun, t),
    hemi: lerp(SUNNY.hemi, STORM.hemi, t),
    sea: lerpColor(SUNNY.sea, STORM.sea, t),
    amp: lerp(SUNNY.amp, STORM.amp, t),
  };
}
