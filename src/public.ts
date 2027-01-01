// Reads a public playlist without a sign-in, from the page that the service shows to everybody.
// These pages are not an official API: a service can change them at any time.
import { parse } from "./services/youtube";
import { clean, type playlistRef } from "./share";
import type { Shared, Track } from "./types";

type Ref = NonNullable<ReturnType<typeof playlistRef>>;
type List = { name?: string; tracks: Track[] };

/** The text of the first matching script. */
function script(html: string, selector: string, start = ""): any {
  let found: string | undefined;
  let text = "";
  new HTMLRewriter()
    .on(selector, {
      text(chunk) {
        text += chunk.text;
        if (!chunk.lastInTextNode) return;
        if (text.trim().startsWith(start)) found ??= text.trim();
        text = "";
      },
    })
    .transform(html);
  return JSON.parse(found?.slice(start.length).replace(/;$/, "") ?? "null");
}

/** All objects in `data` that have the key. */
function having(data: any, key: string): any[] {
  if (!data || typeof data !== "object") return [];
  return [
    ...(key in data ? [data] : []),
    ...Object.values(data).flatMap((value) => having(value, key)),
  ];
}

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  "#x27": "'",
};
const unescape = (s: string) =>
  s.replace(/&(#?\w+);/g, (all, name) => entities[name.toLowerCase()] ?? all);

const readers: Record<Ref["service"], (html: string) => List> = {
  spotify(html) {
    const list = script(html, "script#__NEXT_DATA__")?.props?.pageProps?.state
      ?.data?.entity;
    return {
      name: list?.name,
      tracks: (list?.trackList ?? []).map((t: any) => ({
        title: t.title,
        artist: t.subtitle?.replace(/\u00a0/g, " "),
        link: t.uri?.replace(
          /^spotify:track:/,
          "https://open.spotify.com/track/",
        ),
      })),
    };
  },

  youtube(html) {
    const data = script(html, "script", "var ytInitialData = ");
    return {
      name: data?.metadata?.playlistMetadataRenderer?.title,
      tracks: having(data, "lockupViewModel")
        .map((item) => item.lockupViewModel)
        .filter((v) => v.contentType === "LOCKUP_CONTENT_TYPE_VIDEO")
        .map((v) => {
          const about = v.metadata?.lockupMetadataViewModel;
          const channel =
            about?.metadata?.contentMetadataViewModel?.metadataRows?.[0]
              ?.metadataParts?.[0]?.text?.content;
          return {
            ...parse(about?.title?.content ?? "", channel),
            link: `https://music.youtube.com/watch?v=${v.contentId}`,
          };
        }),
    };
  },

  apple(html) {
    const data = script(html, "script#serialized-server-data");
    return {
      name: script(html, 'script[type="application/ld+json"]')?.name,
      tracks: having(data, "artistName")
        .filter((t) => t.contentDescriptor?.kind === "song")
        .map((t) => ({
          title: t.title,
          artist: t.artistName,
          link: `https://music.apple.com/us/song/${t.contentDescriptor.identifiers?.storeAdamID}`,
        })),
    };
  },

  tidal(html) {
    let name = "";
    const tracks: Track[] = [];
    const add = (key: "title" | "artist") => ({
      text(chunk: { text: string }) {
        const track = tracks.at(-1);
        if (track) track[key] += chunk.text;
      },
    });
    new HTMLRewriter()
      .on("h1.media-album", {
        text(chunk) {
          name += chunk.text;
        },
      })
      .on('list-item[product-type="track"]', {
        element(e) {
          const link = `https://tidal.com/track/${e.getAttribute("product-id")}`;
          tracks.push({ title: "", artist: "", link });
        },
      })
      .on('list-item span[slot="title"]', add("title"))
      .on('list-item span[slot="artist"]', add("artist"))
      .transform(html);
    return {
      name: unescape(name).trim(),
      tracks: tracks.map((t) => ({
        ...t,
        title: unescape(t.title).trim(),
        artist: unescape(t.artist).trim(),
      })),
    };
  },
};

/** Get the playlist from the page. Throws an error when there are no tracks. */
export const extract = (ref: Ref, html: string): Shared =>
  clean({ ...readers[ref.service](html), source: ref.source });

/** `ref` comes from `playlistRef`, so the address is always one of the four services. */
export async function readPublic(ref: Ref): Promise<Shared> {
  const page = {
    spotify: `https://open.spotify.com/embed/playlist/${ref.id}`,
    youtube: `https://www.youtube.com/playlist?list=${ref.id}&hl=en`,
    apple: ref.source,
    tidal: `https://embed.tidal.com/playlists/${ref.id}`,
  }[ref.service];
  const response = await fetch(page, {
    signal: AbortSignal.timeout(10_000),
    // Without this cookie YouTube shows the consent page in Europe.
    headers: { "Accept-Language": "en", Cookie: "SOCS=CAI" },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return extract(ref, await response.text());
}
