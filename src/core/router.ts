/**
 * The active room lives in the URL hash: `#/<room-id>`, optionally with a place in the room:
 * `#/<room-id>/<place>` (e.g. `#/leviathan/shaman`). Ids and places are English and never depend on the locale.
 */
function decode(part: string | undefined): string | null {
  if (!part) return null;
  try {
    return decodeURIComponent(part);
  } catch {
    return null;
  }
}

export function roomIdFromHash(hash: string): string | null {
  const match = /^#\/?([^/?#]+)/.exec(hash);
  return decode(match?.[1]);
}

/** The place after the room id, or null (no place, an empty one or a broken one). */
export function placeFromHash(hash: string): string | null {
  const match = /^#\/?[^/?#]+\/([^/?#]+)/.exec(hash);
  return decode(match?.[1]);
}

export function hashForRoom(id: string, place?: string | null): string {
  const base = `#/${encodeURIComponent(id)}`;
  return place ? `${base}/${encodeURIComponent(place)}` : base;
}
