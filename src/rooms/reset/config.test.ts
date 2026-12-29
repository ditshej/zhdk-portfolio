import { describe, expect, it } from 'vitest';
import {
  COMPANIONS,
  GHOST_RADIUS,
  PASSAGE_ANGLE,
  RESET_SPOTS,
  RESET_START,
  ROOM_RADIUS,
  TORCHES,
  TORCH_COUNT,
} from './config';

const norm = (a: number) => ((a % 360) + 360) % 360;

describe('reset config', () => {
  it('has 8 torch places in equal angles, exactly one empty', () => {
    expect(TORCHES).toHaveLength(TORCH_COUNT);
    for (let i = 1; i < TORCHES.length; i++) {
      const a = TORCHES[i];
      const b = TORCHES[i - 1];
      expect(norm((a?.angle ?? 0) - (b?.angle ?? 0))).toBeCloseTo(45, 9);
    }
    expect(TORCHES.filter((t) => !t.present)).toHaveLength(1);
    expect(TORCHES.filter((t) => t.present)).toHaveLength(7);
  });

  it('puts the shaft left of the passage, seen from inside', () => {
    // The passage is at the top of the picture; seen from inside, left is -x.
    expect(PASSAGE_ANGLE).toBe(-90);
    const { shaft, passage } = RESET_SPOTS;
    expect(shaft.x).toBeLessThan(passage.x);
    // Left of the line from the middle to the passage (z down): cross product > 0.
    const cross = passage.x * shaft.z - passage.z * shaft.x;
    expect(cross).toBeLessThan(0);
  });

  it('keeps every named place inside the circle', () => {
    for (const [name, s] of Object.entries(RESET_SPOTS)) {
      expect(Math.hypot(s.x, s.z), name).toBeLessThanOrEqual(ROOM_RADIUS);
    }
    expect(Object.keys(RESET_SPOTS).sort()).toEqual(
      ['aldir', 'dwarf', 'halfling', 'missingTorch', 'passage', 'shaft'].sort(),
    );
  });

  it('keeps no torch place on the passage and the start free', () => {
    for (const t of TORCHES)
      expect(
        Math.hypot(t.x - RESET_SPOTS.passage.x, t.z - RESET_SPOTS.passage.z),
      ).toBeGreaterThan(RESET_SPOTS.passage.r);
    for (const c of COMPANIONS)
      expect(
        Math.hypot(RESET_START.x - c.x, RESET_START.z - c.z),
      ).toBeGreaterThan(c.r + GHOST_RADIUS);
  });
});
