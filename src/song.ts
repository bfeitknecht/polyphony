import type { Track } from "./types";

/** Only send public track IDs to known metadata APIs. */
export function songSource(input: string) {
  const url = URL.parse(input);
  if (!url || url.protocol !== "https:" || url.username || url.password)
    throw new Error("Paste a public HTTPS song link.");
  const { hostname, pathname, searchParams } = url;
  if (hostname === "open.spotify.com") {
    const id = /^\/(?:intl-[\w-]+\/)?track\/([a-zA-Z0-9]{22})\/?$/.exec(
      pathname,
    )?.[1];
    if (!id) throw new Error("Paste a Spotify track link.");
    const source = `https://open.spotify.com/track/${id}`;
    return {
      source,
      api: `https://open.spotify.com/oembed?url=${encodeURIComponent(source)}`,
    };
  }
  if (
    [
      "youtube.com",
      "www.youtube.com",
      "music.youtube.com",
      "m.youtube.com",
      "youtu.be",
    ].includes(hostname)
  ) {
    const id =
      hostname === "youtu.be"
        ? pathname.slice(1)
        : pathname === "/watch"
          ? searchParams.get("v")
          : /^\/(?:shorts|embed)\/([^/]+)/.exec(pathname)?.[1];
    if (!id || !/^[\w-]{11}$/.test(id))
      throw new Error("Paste a YouTube video link.");
    const video = `https://www.youtube.com/watch?v=${id}`;
    return {
      source:
        hostname === "music.youtube.com"
          ? `https://music.youtube.com/watch?v=${id}`
          : video,
      api: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(video)}`,
    };
  }
  if (hostname === "music.apple.com") {
    const id =
      searchParams.get("i") ??
      /\/song\/(?:[^/]+\/)?(\d+)\/?$/.exec(pathname)?.[1];
    if (!id || !/^\d+$/.test(id))
      throw new Error("Paste an Apple Music song link.");
    const country = /^\/([a-z]{2})\//.exec(pathname)?.[1] ?? "us";
    return {
      source: `https://music.apple.com/${country}/song/${id}`,
      api: `https://itunes.apple.com/lookup?id=${id}&country=${country}`,
    };
  }
  if (
    ["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com"].includes(
      hostname,
    ) &&
    /^\/[^/]+\/[^/]+\/?$/.test(pathname)
  ) {
    const source = "https://soundcloud.com" + pathname.replace(/\/$/, "");
    return {
      source,
      api: `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(source)}`,
    };
  }
  if (hostname === "music.amazon.com" || hostname === "www.amazon.com") {
    const id =
      searchParams.get("trackAsin") ??
      /\/tracks\/([A-Z0-9]{10})\/?$/.exec(pathname)?.[1];
    if (id && /^[A-Z0-9]{10}$/.test(id))
      return { source: `https://music.amazon.com/tracks/${id}` };
  }
  if (["tidal.com", "www.tidal.com", "listen.tidal.com"].includes(hostname)) {
    const id = /\/track\/(\d+)\/?$/.exec(pathname)?.[1];
    if (id) return { source: `https://tidal.com/track/${id}` };
  }
  if (["deezer.com", "www.deezer.com"].includes(hostname)) {
    const id = /\/track\/(\d+)\/?$/.exec(pathname)?.[1];
    if (id) return { source: `https://www.deezer.com/track/${id}` };
  }
  return { source: url.href };
}

/** A video title without "(Official Video)" and the like. */
export const plainTitle = (title: string) =>
  title.replace(
    /\s*[(\[](official (?:music |lyric )?(?:video|audio)|4k remaster)[)\]]/gi,
    "",
  );

export async function lookup(
  api: string,
): Promise<Track & { releaseDate?: string }> {
  const response = await fetch(api, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Song lookup failed.");
  const data = await response.json();
  const song = data.results?.[0];
  let title = song?.trackName ?? data.title;
  let artist = song?.artistName ?? data.author_name ?? "";
  if (typeof title !== "string" || !title.trim() || typeof artist !== "string")
    throw new Error("Missing song details.");
  if (data.provider_name === "YouTube") {
    const parts = /^(.+?) [-–—] (.+)$/.exec(title);
    artist = parts?.[1] ?? artist.replace(/ - Topic$/, "");
    title = plainTitle(parts?.[2] ?? title);
  }
  if (artist && title.endsWith(` by ${artist}`))
    title = title.slice(0, -artist.length - 4);
  return { title, artist, releaseDate: song?.releaseDate };
}
