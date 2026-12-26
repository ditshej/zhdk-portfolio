/** The active room lives in the URL hash: `#/<room-id>`. */
export function roomIdFromHash(hash: string): string | null {
  const match = /^#\/?([^/?#]+)/.exec(hash);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

export function hashForRoom(id: string): string {
  return `#/${encodeURIComponent(id)}`;
}
