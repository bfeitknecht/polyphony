import { lookup, songSource } from "./song";
import type { Track } from "./types";

// Only construct links from known catalog IDs. Never use a URL from a search result.
const catalogs = [
  [
    "s",
    "Spotify",
    "P2207",
    "https://open.spotify.com/track/",
    /^[a-zA-Z0-9]{22}$/,
  ],
  ["y", "YouTube", "P1651", "https://www.youtube.com/watch?v=", /^[\w-]{11}$/],
  [
    "m",
    "YouTube",
    "P1651",
    "https://music.youtube.com/watch?v=",
    /^[\w-]{11}$/,
  ],
  ["a", "Apple Music", "P10110", "https://music.apple.com/us/song/", /^\d+$/],
  ["t", "TIDAL", "P4578", "https://tidal.com/track/", /^\d+$/],
  ["d", "Deezer", "P2724", "https://www.deezer.com/track/", /^\d+$/],
  ["c", "SoundCloud", "P3040", "https://soundcloud.com/", /^[\w-]+\/[\w-]+$/],
  ["r", "Pandora", "P10136", "https://www.pandora.com/track/", /^TR[\w-]+$/],
  [
    "b",
    "Bandcamp",
    "P12341",
    "https://bandcamp.com/EmbeddedPlayer/track=",
    /^\d+$/,
  ],
  [
    "u",
    "Audiomack",
    "P13532",
    "https://audiomack.com/",
    /^[\w-]+\/song\/[\w-]+$/,
  ],
  ["x", "Yandex Music", "P13289", "https://music.yandex.ru/track/", /^\d+$/],
  [
    "z",
    "Amazon Music",
    "P13398",
    "https://music.amazon.com/tracks/",
    /^[A-Z0-9]{10}$/,
  ],
] as const;

export const searches = [
  ["Spotify", "https://open.spotify.com/search/"],
  ["Apple Music", "https://music.apple.com/search?term="],
  ["YouTube", "https://music.youtube.com/search?q="],
  ["TIDAL", "https://tidal.com/search?q="],
  ["SoundCloud", "https://soundcloud.com/search/sounds?q="],
  ["Deezer", "https://www.deezer.com/search/"],
  ["Amazon Music", "https://music.amazon.com/search/"],
  ["Bandcamp", "https://bandcamp.com/search?item_type=t&q="],
  ["Qobuz", "https://www.qobuz.com/us-en/search?q="],
  ["Pandora", "https://www.pandora.com/search/"],
  ["Audiomack", "https://audiomack.com/search?q="],
  ["Yandex Music", "https://music.yandex.ru/search?text="],
] as const;

export function destinations(links: Map<string, string>, track: Track) {
  const items = Array.from(links, ([name, href]) => ({
    name,
    href,
    search: false,
  }));
  if (track.title) {
    const query = encodeURIComponent(`${track.artist} ${track.title}`.trim());
    for (const [name, prefix] of searches)
      if (!links.has(name))
        items.push({ name, href: prefix + query, search: true });
  }
  return items;
}

function identify(source: string) {
  for (const [code, label, property, prefix, valid] of catalogs) {
    if (!source.startsWith(prefix)) continue;
    const id = source.slice(prefix.length);
    if (valid.test(id)) return { code, label, property, id };
  }
}

export function songKey(source: string): string {
  const ref = identify(source);
  return ref ? `${ref.code}/${ref.id}` : `url/${encodeURIComponent(source)}`;
}

export function readSongKey(key: string): string {
  if (key.startsWith("url/"))
    return songSource(decodeURIComponent(key.slice(4))).source;
  for (const [code, , , prefix, valid] of catalogs)
    if (key.startsWith(`${code}/`) && valid.test(key.slice(2)))
      return prefix + key.slice(2);
  throw new Error("Invalid song link.");
}

type Row = {
  p: { value: string };
  id: { value: string };
  title?: { value: string };
  artist?: { value: string };
  date?: { value: string };
};

export function releaseYear(dates: unknown[]) {
  const years = dates.flatMap((date) => {
    const year =
      typeof date === "string" && /^([1-9]\d{3})(?:-|$)/.exec(date)?.[1];
    return year ? [year] : [];
  });
  return years.sort()[0];
}

async function recordings(pattern: string): Promise<Row[]> {
  const query = `SELECT DISTINCT ?p ?id ?title ?artist ?date WHERE {
    ${pattern}
    VALUES ?p { ${[...new Set(catalogs.map(([, , property]) => `wdt:${property}`))].join(" ")} }
    ?song ?p ?id.
    OPTIONAL { ?song (wdt:P577|wdt:P2550/wdt:P577) ?date }
    OPTIONAL { ?song rdfs:label ?title FILTER(lang(?title) IN ("en","mul")) }
    OPTIONAL { ?song wdt:P175 ?a. ?a rdfs:label ?artist FILTER(lang(?artist) IN ("en","mul")) }
  } LIMIT 30`;
  const url = new URL("https://query.wikidata.org/sparql");
  url.search = new URLSearchParams({ query, format: "json" }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) return [];
  const rows = (await response.json()).results.bindings;
  return rows.filter(
    (row: Row) =>
      typeof row?.p?.value === "string" && typeof row.id?.value === "string",
  );
}

export function directLinks(source: string, rows: Row[]) {
  const host = new URL(source).hostname;
  const label =
    identify(source)?.label ??
    searches.find(([, prefix]) => {
      const domain = new URL(prefix).hostname.replace(/^www\./, "");
      return host === domain || host.endsWith(`.${domain}`);
    })?.[0] ??
    host;
  const links = new Map([[label, source]]);
  for (const row of rows) {
    for (const [, name, property, prefix, valid] of catalogs) {
      if (
        row.p.value.endsWith(`/${property}`) &&
        valid.test(row.id.value) &&
        !links.has(name)
      )
        links.set(name, prefix + row.id.value);
    }
  }
  return links;
}

async function appleMatch(track: Track) {
  const term = encodeURIComponent(`${track.artist} ${track.title}`);
  const response = await fetch(
    `https://itunes.apple.com/search?entity=song&limit=10&term=${term}`,
    { signal: AbortSignal.timeout(4000) },
  );
  if (!response.ok) return;
  const results = (await response.json()).results;
  return results.find(
    (song: { trackName: string; artistName: string; trackId: number }) =>
      song.trackName.toLowerCase() === track.title.toLowerCase() &&
      song.artistName.toLowerCase() === track.artist.toLowerCase() &&
      Number.isSafeInteger(song.trackId),
  );
}

export async function resolveSong(
  input: string,
  known?: Track & { releaseDate?: string },
) {
  const { source, api } = songSource(input);
  const ref = identify(source);
  // A video and a recording can have separate entries for the same work and performer.
  const key = ref && `wdt:${ref.property} "${ref.id}"`;
  const [metadata, byId] = await Promise.all([
    known ?? (api ? lookup(api).catch(() => undefined) : undefined),
    key
      ? recordings(`{ ?song ${key} } UNION {
      ?source ${key}; wdt:P2550 ?work; wdt:P175 ?performer.
      ?song wdt:P2550 ?work; wdt:P175 ?performer.
    }`).catch(() => [])
      : [],
  ]);
  let rows = byId;
  if (!rows.length && metadata?.title && metadata.artist) {
    const title = JSON.stringify(metadata.title);
    rows = await recordings(`VALUES ?label { ${title}@en ${title}@mul }
      ?song rdfs:label ?label; wdt:P175 ?performer.
      ?performer rdfs:label ?name FILTER(str(?name)=${JSON.stringify(metadata.artist)})`).catch(
      () => [],
    );
  }
  const links = directLinks(source, rows);
  const title = metadata?.title || rows[0]?.title?.value || "";
  const artist = metadata?.artist || rows[0]?.artist?.value || "";
  const dates = rows.map((row) => row.date?.value);
  dates.push(metadata?.releaseDate);
  if (
    title &&
    artist &&
    !links.has("Apple Music") &&
    new URL(source).hostname !== "music.apple.com"
  ) {
    const match = await appleMatch({ title, artist }).catch(() => undefined);
    if (match) {
      links.set(
        "Apple Music",
        `https://music.apple.com/us/song/${match.trackId}`,
      );
      dates.push(match.releaseDate);
    }
  }
  return { source, title, artist, year: releaseYear(dates), links };
}
