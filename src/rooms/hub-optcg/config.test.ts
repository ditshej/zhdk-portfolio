import { describe, expect, it } from 'vitest';
import { messages } from '../../i18n';
import { approachTile, talkerInFront } from '../../core/interact';
import { findTilePath, isFree, kindAt, tileOf } from '../../core/tilegrid';
import { HUB_GRID, HUB_PEOPLE, HUB_SPOTS, HUB_START } from './config';

describe('card club people', () => {
  it('every person has their own text key in EN and DE', () => {
    const keys = HUB_PEOPLE.map((p) => p.textKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(HUB_PEOPLE.map((p) => p.id)).size).toBe(HUB_PEOPLE.length);
    for (const locale of ['en', 'de'] as const)
      for (const key of keys) {
        const text = messages[locale][key];
        expect(text.length).toBeGreaterThan(0);
        // Three lines of 17 characters fit in the text box.
        expect(text.length).toBeLessThanOrEqual(51);
      }
    const sentences = keys.map((k) => messages.en[k]);
    expect(new Set(sentences).size).toBe(sentences.length);
  });

  it('has 5 tables worth of players and a barkeeper', () => {
    expect(HUB_PEOPLE.filter((p) => p.kind === 'barkeeper')).toHaveLength(1);
    expect(
      HUB_PEOPLE.filter((p) => p.kind === 'player').length,
    ).toBeGreaterThan(4);
  });

  it('people are obstacles; the start and the exit are reachable; everyone can be approached', () => {
    for (const p of HUB_PEOPLE) {
      for (const t of p.tiles)
        expect(kindAt(HUB_GRID, t.c, t.r)).toBe('obstacle');
      const spot = approachTile(
        p,
        (t) => isFree(HUB_GRID, t.c, t.r),
        tileOf(HUB_START),
      );
      expect(spot).not.toBeNull();
      if (!spot) continue;
      // Reachable from the start, and from there the person is in front.
      const path = findTilePath(HUB_GRID, tileOf(HUB_START), spot.tile);
      const end = path.at(-1) ?? tileOf(HUB_START);
      expect(end).toEqual(spot.tile);
      const centre = { x: spot.tile.c + 0.5, z: spot.tile.r + 0.5 };
      expect(talkerInFront(HUB_PEOPLE, centre, spot.facing)).toBe(p);
    }
  });
});

describe('coloured spots', () => {
  it('there are three: red, yellow, blue; only the blue one links to the project', () => {
    expect(HUB_SPOTS.map((s) => s.id)).toEqual(['board', 'terminal', 'chest']);
    expect(new Set(HUB_SPOTS.map((s) => s.color)).size).toBe(3);
    expect(HUB_SPOTS.filter((s) => s.link).map((s) => s.link)).toEqual([
      'https://hub.optcg.ch',
    ]);
  });

  it('every spot has its sentence and card texts in EN and DE', () => {
    for (const spot of HUB_SPOTS)
      for (const locale of ['en', 'de'] as const) {
        const m = messages[locale];
        expect(m[spot.say].length).toBeGreaterThan(0);
        expect(m[spot.say].length).toBeLessThanOrEqual(51);
        expect(m[spot.title].length).toBeGreaterThan(0);
        expect(m[spot.title].length).toBeLessThanOrEqual(14);
        expect(m[spot.text].length).toBeGreaterThan(0);
        expect(m[spot.text].length).toBeLessThanOrEqual(64);
      }
  });

  it('each spot can be reached and approached from the start', () => {
    for (const spot of HUB_SPOTS) {
      const here = approachTile(
        spot,
        (t) => isFree(HUB_GRID, t.c, t.r),
        tileOf(HUB_START),
      );
      expect(here).not.toBeNull();
      if (!here) continue;
      const path = findTilePath(HUB_GRID, tileOf(HUB_START), here.tile);
      expect(path.at(-1) ?? tileOf(HUB_START)).toEqual(here.tile);
      const centre = { x: here.tile.c + 0.5, z: here.tile.r + 0.5 };
      expect(talkerInFront(HUB_SPOTS, centre, here.facing)).toBe(spot);
    }
  });
});
