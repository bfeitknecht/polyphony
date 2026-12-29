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
});

export const spotify: Service = {
  id: "spotify",
  label: "Spotify",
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
