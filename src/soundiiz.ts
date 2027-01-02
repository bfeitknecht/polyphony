// Hands a stored playlist to Soundiiz. It makes a page where a visitor adds the tracks to their own account.
// https://soundiiz.com/api/doc/public_import: free, no key, 200 tracks, 10 requests in a minute.
import type { Shared } from "./types";

const PAGE = "https://soundiiz.com/go/import-playlist";
export const MAX = 200;

/** The names of the services at Soundiiz. */
const names = new Map([
  ["apple", "applemusicapp"],
  ["spotify", "spotify"],
  ["youtube", "ytmusic"],
  ["tidal", "tidal"],
  ["soundcloud", "soundcloud"],
]);

/** What Soundiiz gets. Undefined for an unknown service. */
export function payload(playlist: Shared, to: string) {
  const destination = names.get(to);
  if (!destination) return;
  return {
    title: playlist.name,
    sourceName: "polyphony",
    destination,
    tracklist: playlist.tracks
      .slice(0, MAX)
      .map(({ title, artist, album, isrc }) => ({
        title,
        // One string: a comma can be part of a name, as in "Earth, Wind & Fire".
        ...(artist && { artists: [artist] }),
        ...(album && { album }),
        ...(isrc && { isrc }),
      })),
  };
}

/** Returns the address of the import page. It works for 24 hours. */
export async function importPage(
  body: NonNullable<ReturnType<typeof payload>>,
): Promise<string> {
  const response = await fetch(PAGE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const url = (await response.json().catch(() => null))?.shareUrl;
  if (!response.ok || !String(url).startsWith(`${PAGE}/`))
    throw new Error(`Soundiiz: HTTP ${response.status}`);
  return url;
}
