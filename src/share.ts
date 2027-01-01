// Share links: https://polyphony.0xbf.ch/?to=<service>#v1.<payload>
// <payload> is base64url (no padding) of raw DEFLATE of the UTF-8 JSON of a `Shared` value.
import type { Shared, Track } from "./types";

const playlistURLs = {
  spotify: "https://open.spotify.com/playlist/",
  youtube: "https://music.youtube.com/playlist?list=",
  tidal: "https://tidal.com/playlist/",
};

export function playlistRef(source: string) {
  const url = URL.parse(source);
  if (!url || url.protocol !== "https:" || url.username || url.password) return;
  const host = url.hostname;
  let service: keyof typeof playlistURLs;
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
    id = url.searchParams.get("list");
  } else {
    if (host === "open.spotify.com") service = "spotify";
    else if (["tidal.com", "listen.tidal.com"].includes(host))
      service = "tidal";
    else return;
    id = /^\/(?:intl-[\w-]+\/)?playlist\/([\w-]+)\/?$/.exec(url.pathname)?.[1];
  }
  if (!id || !/^[\w-]{1,128}$/.test(id)) return;
  return {
    service,
    id,
    source: playlistURLs[service] + id,
    key: `p/${service}/${id}`,
  };
}

export function readPlaylistKey(key: string) {
  for (const [service, prefix] of Object.entries(playlistURLs)) {
    if (key.startsWith(`p/${service}/`)) {
      const ref = playlistRef(prefix + key.slice(service.length + 3));
      if (ref?.key === key) return ref;
    }
  }
  throw new Error("Invalid playlist link.");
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
      return [
        {
          title,
          artist: text(t.artist) ?? "",
          ...(album && { album }),
          ...(isrc && { isrc }),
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

const pipe = (
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
) => new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer();

/** Return the URL fragment `v1.<payload>` (without "#"). */
export async function encode(playlist: Shared): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(clean(playlist)));
  const bytes = new Uint8Array(
    await pipe(json, new CompressionStream("deflate-raw")),
  );
  return `v1.${bytes.toBase64({ alphabet: "base64url", omitPadding: true })}`;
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
        await pipe(bytes, new DecompressionStream("deflate-raw")),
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

/** Make a full share link. `base` is the app URL, for example "https://polyphony.0xbf.ch/". */
export async function link(
  playlist: Shared,
  base: string,
  to?: string,
): Promise<string> {
  return `${base}${to ? `?to=${to}` : ""}#${await encode(playlist)}`;
}
