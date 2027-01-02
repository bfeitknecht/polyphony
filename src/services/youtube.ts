import { config } from "../config";
import { call, HttpError } from "../http";
import { load, save } from "../oauth";
import { plainTitle } from "../song";
import type { Found, Service, Track } from "../types";

// YouTube Data API v3. All visitors share the daily quota: 100 searches, and 10,000 units for the rest.
// A read costs 1 unit, an insert 50.
const API = "https://www.googleapis.com/youtube/v3";
declare const google: any;

let gis: Promise<void> | undefined;
/** Load the Google Identity Services script only when the user signs in to YouTube. */
function loadGis(): Promise<void> {
  gis ??= new Promise((done, fail) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = () => done();
    script.onerror = () =>
      fail(new Error("Cannot load the Google sign-in script."));
    document.head.append(script);
  });
  return gis;
}

async function get(path: string, init?: RequestInit): Promise<any> {
  const token = load("youtube");
  if (!token || Date.now() > token.expires - 60_000) {
    save("youtube", null);
    throw new Error("Your YouTube sign-in ended. Sign in again.");
  }
  try {
    return await call(API + path, token.access, init);
  } catch (error) {
    const body = error instanceof HttpError && error.body?.error;
    // The search limit answers "Quota exceeded for ... 'Search Queries per day'" with another reason.
    if (
      body?.errors?.[0]?.reason === "quotaExceeded" ||
      /per day/.test(body?.message)
    )
      throw new Error(
        "The YouTube API quota is used up. It resets at midnight Pacific time.",
      );
    throw error;
  }
}

async function pages(path: string): Promise<any[]> {
  const items = [];
  let pageToken = "";
  do {
    const page = await get(
      `${path}&maxResults=50${pageToken && `&pageToken=${pageToken}`}`,
    );
    items.push(...page.items);
    pageToken = page.nextPageToken ?? "";
  } while (pageToken);
  return items;
}

/** The API escapes HTML in titles. */
const unescape = (s: string) =>
  new DOMParser().parseFromString(s, "text/html").documentElement.textContent ??
  s;

/** Get artist and title from a video title and its channel ("Artist - Topic" or "Artist - Title"). */
export function parse(title: string, channel = ""): Track {
  const parts = title.split(" - ");
  if (!channel.endsWith(" - Topic") && parts.length > 1)
    return {
      artist: parts[0]!,
      title: plainTitle(parts.slice(1).join(" - ")),
    };
  return { artist: channel.replace(/ - Topic$/, ""), title: plainTitle(title) };
}

export const youtube: Service = {
  id: "youtube",
  label: "YouTube Music",
  icon: "M12 0C5.376 0 0 5.376 0 12s5.376 12 12 12 12-5.376 12-12S18.624 0 12 0zm0 19.104c-3.924 0-7.104-3.18-7.104-7.104S8.076 4.896 12 4.896s7.104 3.18 7.104 7.104-3.18 7.104-7.104 7.104zm0-13.332c-3.432 0-6.228 2.796-6.228 6.228S8.568 18.228 12 18.228s6.228-2.796 6.228-6.228S15.432 5.772 12 5.772zM9.684 15.54V8.46L15.816 12l-6.132 3.54z",
  signedIn: () => load("youtube") !== null,
  signOut: () => save("youtube", null),

  async signIn() {
    await loadGis();
    await new Promise<void>((done, fail) =>
      google.accounts.oauth2
        .initTokenClient({
          client_id: config.google,
          scope: "https://www.googleapis.com/auth/youtube",
          callback: (r: any) => {
            if (r.error)
              return fail(new Error(`YouTube sign-in failed: ${r.error}.`));
            save("youtube", {
              access: r.access_token,
              expires: Date.now() + r.expires_in * 1000,
            });
            done();
          },
          error_callback: (e: any) =>
            fail(new Error(`YouTube sign-in failed: ${e.message ?? e.type}.`)),
        })
        .requestAccessToken(),
    );
  },

  async playlists() {
    const all = await pages("/playlists?part=snippet,contentDetails&mine=true");
    return all.map((p) => ({
      id: p.id,
      name: p.snippet.title,
      count: p.contentDetails?.itemCount,
    }));
  },

  async read(id) {
    const [meta] = (await get(`/playlists?part=snippet&id=${id}`)).items;
    const items = await pages(`/playlistItems?part=snippet&playlistId=${id}`);
    const tracks = items
      .filter((i) => i.snippet.videoOwnerChannelTitle)
      .map((i) => ({
        ...parse(i.snippet.title, i.snippet.videoOwnerChannelTitle),
        link: `https://music.youtube.com/watch?v=${i.snippet.resourceId.videoId}`,
      }));
    return {
      name: meta?.snippet.title ?? "YouTube playlist",
      source: `https://music.youtube.com/playlist?list=${id}`,
      tracks,
    };
  },

  async find(track) {
    const q = encodeURIComponent(`${track.artist} ${track.title}`);
    const result = await get(
      `/search?part=snippet&type=video&videoCategoryId=10&maxResults=5&q=${q}`,
    );
    return result.items.map((i: any): Found => ({
      id: i.id.videoId,
      ...parse(unescape(i.snippet.title), unescape(i.snippet.channelTitle)),
    }));
  },

  async create(name, ids) {
    const playlist = await get("/playlists?part=snippet,status", {
      method: "POST",
      body: JSON.stringify({
        snippet: { title: name, description: "Made with polyphony" },
        status: { privacyStatus: "private" },
      }),
    });
    for (const videoId of ids) {
      await get("/playlistItems?part=snippet", {
        method: "POST",
        body: JSON.stringify({
          snippet: {
            playlistId: playlist.id,
            resourceId: { kind: "youtube#video", videoId },
          },
        }),
      });
    }
    return `https://music.youtube.com/playlist?list=${playlist.id}`;
  },

  max: 100,
  cost: (n) =>
    `YouTube allows 100 searches a day for all visitors together. This uses ${n}.`,
};
