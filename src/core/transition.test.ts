import { describe, expect, it } from 'vitest';
import {
  MAX_ZOOM,
  transitionFrame,
  transitionKind,
  transitionSeconds,
} from './transition';

describe('transitionKind', () => {
  it('zooms in and out between the garden and leviathan', () => {
    expect(transitionKind('entrance', 'leviathan')).toBe('in');
    expect(transitionKind('leviathan', 'entrance')).toBe('out');
  });
  it('leaves every other switch plain', () => {
    expect(transitionKind(null, 'leviathan')).toBeNull();
    expect(transitionKind('entrance', 'hub-optcg')).toBeNull();
    expect(transitionKind('entrance', 'entrance')).toBeNull();
    expect(transitionKind('leviathan', 'mirror-garden')).toBeNull();
  });
});

describe('transitionFrame', () => {
  it('lasts between 0.8 and 1.5 s, reduced motion less', () => {
    expect(transitionSeconds(false)).toBeGreaterThanOrEqual(0.8);
    expect(transitionSeconds(false)).toBeLessThanOrEqual(1.5);
    expect(transitionSeconds(true)).toBeLessThan(0.5);
  });
  it('going in: zooms into the door, is black at the switch, then clears', () => {
    expect(transitionFrame('in', 0, false)).toEqual({
      zoom: 1,
      dark: 0,
      switched: false,
    });
    const mid = transitionFrame('in', 0.49, false);
    expect(mid.zoom).toBeGreaterThan(MAX_ZOOM * 0.8);
    const at = transitionFrame('in', 0.5, false);
    expect(at.switched).toBe(true);
    expect(at.dark).toBe(1);
    expect(at.zoom).toBe(1);
    expect(transitionFrame('in', 1, false).dark).toBe(0);
  });
  it('going out: dark first, then zooms out of the door', () => {
    expect(transitionFrame('out', 0.25, false).zoom).toBe(1);
    const at = transitionFrame('out', 0.5, false);
    expect(at.dark).toBe(1);
    expect(at.zoom).toBeCloseTo(MAX_ZOOM);
    const end = transitionFrame('out', 1, false);
    expect(end.zoom).toBeCloseTo(1);
    expect(end.dark).toBe(0);
  });
  it('is never brighter than the start in between (no flash)', () => {
    for (let t = 0; t <= 1; t += 0.05) {
      const f = transitionFrame('in', t, false);
      expect(f.dark).toBeGreaterThanOrEqual(0);
      expect(f.dark).toBeLessThanOrEqual(1);
    }
  });
  it('reduced motion never zooms', () => {
    for (const kind of ['in', 'out'] as const)
      for (let t = 0; t <= 0.2; t += 0.02)
        expect(transitionFrame(kind, t, true).zoom).toBe(1);
    expect(transitionFrame('in', 0.1, true).dark).toBe(1);
  });
});
