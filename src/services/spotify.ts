import { config } from "../config";
import { call } from "../http";
import { authorize, load, save, token, type Pkce } from "../oauth";
import type { Found, Service } from "../types";

const API = "https://api.spotify.com/v1";
const pkce: Pkce = {
  name: "spotify",
  authUrl: "https://accounts.spotify.com/authorize",
  tokenUrl: "https://accounts.spotify.com/api/token",
  clientId: config.spotify,
  scope:
    "playlist-read-private playlist-read-collaborative playlist-modify-private playlist-modify-public",
};

const get = async (path: string, init?: RequestInit) =>
  call(path.startsWith("https:") ? path : API + path, await token(pkce), init);
const post = (path: string, body: unknown) =>
  get(path, { method: "POST", body: JSON.stringify(body) });

async function pages(path: string): Promise<any[]> {
  const items = [];
  for (let next: string | null = path; next;) {
    const page = await get(next);
    items.push(...page.items);
    next = page.next;
  }
  return items;
}

const toFound = (t: any): Found => ({
  id: t.uri,
  title: t.name,
  artist: t.artists.map((a: any) => a.name).join(", "),
  album: t.album?.name,
  isrc: t.external_ids?.isrc,
  // A local file has no ID.
  ...(t.id && { link: `https://open.spotify.com/track/${t.id}` }),
});

export const spotify: Service = {
  id: "spotify",
  label: "Spotify",
  icon: "M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z",
  signedIn: () => load(pkce.name) !== null,
  signIn: () => authorize(pkce),
  signOut: () => save(pkce.name, null),

  async playlists() {
    const all = await pages("/me/playlists?limit=50");
    return all.map((p) => ({ id: p.id, name: p.name, count: p.items?.total }));
  },

  async read(id) {
    const meta = await get(`/playlists/${id}?fields=name,external_urls`);
    const entries = await pages(
      `/playlists/${id}/items?limit=50&additional_types=track`,
    );
    const tracks = entries
      .map((entry) => entry.item)
      .filter((t) => t?.type === "track" && t.name)
      .map(toFound);
    return { name: meta.name, source: meta.external_urls?.spotify, tracks };
  },

  async find(track) {
    const search = async (q: string): Promise<Found[]> =>
      (
        await get(`/search?type=track&limit=5&q=${encodeURIComponent(q)}`)
      ).tracks.items.map(toFound);
    if (track.isrc) {
      const hits = await search(`isrc:${track.isrc}`);
      if (hits.length) return hits;
    }
    return search(`${track.title} ${track.artist}`);
  },

  async create(name, ids) {
    const body = { name, public: false, description: "Made with polyphony" };
    const playlist = await post("/me/playlists", body);
    for (let i = 0; i < ids.length; i += 100) {
      await post(`/playlists/${playlist.id}/items`, {
        uris: ids.slice(i, i + 100),
      });
    }
    return playlist.external_urls.spotify;
  },
};
