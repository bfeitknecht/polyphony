// What a share link holds, and the `#v1.` links of the gallery (docs/share-links.md).
import { identify } from "./catalog";
import type { Shared, Track } from "./types";

const labels = {
  spotify: "Spotify",
  youtube: "YouTube Music",
  tidal: "TIDAL",
  apple: "Apple Music",
};

/** Read the address of a playlist on a known service. */
export function playlistRef(source: string) {
  const url = URL.parse(source);
  if (!url || url.protocol !== "https:" || url.username || url.password) return;
  const host = url.hostname;
  let service: keyof typeof labels;
  let base: string;
  let id: string | null | undefined;
  if (
    [
      "www.youtube.com",
      "youtube.com",
      "music.youtube.com",
      "m.youtube.com",
    ].includes(host) &&
    url.pathname === "/playlist"
  ) {
    service = "youtube";
    base = "https://music.youtube.com/playlist?list=";
    id = url.searchParams.get("list");
  } else if (host === "music.apple.com") {
    const path = /^\/([a-z]{2})\/playlist\/(?:[^/]+\/)?(pl\.[\w-]+)\/?$/.exec(
      url.pathname,
    );
    service = "apple";
    base = `https://music.apple.com/${path?.[1]}/playlist/`;
    id = path?.[2];
  } else {
    if (host === "open.spotify.com") service = "spotify";
    else if (["tidal.com", "www.tidal.com", "listen.tidal.com"].includes(host))
      service = "tidal";
    else return;
    base = `https://${host.replace(/^(www|listen)\./, "")}/playlist/`;
    id = /^\/(?:intl-[\w-]+\/|browse\/)?playlist\/([\w-]+)\/?$/.exec(
      url.pathname,
    )?.[1];
  }
  if (!id || !/^[\w.-]{1,128}$/.test(id)) return;
  return {
    service,
    id,
    label: labels[service],
    source: base + id,
  };
}

const text = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v : undefined;

/** Keep only the known keys. Leave out empty optional keys. Fail when there are no tracks. */
export function clean(x: any): Shared {
  const tracks: Track[] = (Array.isArray(x?.tracks) ? x.tracks : []).flatMap(
    (t: any) => {
      const title = text(t?.title);
      if (!title) return [];
      const album = text(t.album);
      const isrc = text(t.isrc);
      const link = text(t.link);
      return [
        {
          title,
          artist: text(t.artist) ?? "",
          ...(album && { album }),
          ...(isrc && { isrc }),
          ...(link && identify(link) && { link }),
        },
      ];
    },
  );
  if (!tracks.length) throw new Error("The playlist has no tracks.");
  const source = text(x.source);
  return {
    name: text(x.name) ?? "Untitled playlist",
    ...(x.song === true && tracks.length === 1 && { song: true as const }),
    ...(source?.startsWith("https://") && { source }),
    tracks,
  };
}

/** Read a URL fragment `v1.<payload>` (with or without "#"). Throws an error with a clear message. */
export async function decode(fragment: string): Promise<Shared> {
  let data: unknown;
  try {
    const payload = /^#?v1\.(.+)$/.exec(fragment)?.[1];
    if (!payload) throw new Error("no v1 payload");
    const bytes = Uint8Array.fromBase64(payload, { alphabet: "base64url" });
    data = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        await new Response(
          new Blob([bytes])
            .stream()
            .pipeThrough(new DecompressionStream("deflate-raw")),
        ).arrayBuffer(),
      ),
    );
  } catch {
    throw new Error("This share link is broken: it does not decode.");
  }
  try {
    return clean(data);
  } catch {
    throw new Error("This share link has no tracks.");
  }
}
