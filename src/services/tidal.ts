import { config } from "../config";
import { call } from "../http";
import { authorize, load, save, token, type Pkce } from "../oauth";
import type { Found, Service } from "../types";

// TIDAL OpenAPI v2 uses JSON:API: resources in `data`, related resources in `included`.
const API = "https://openapi.tidal.com/v2";
const JSON_API = "application/vnd.api+json";
const pkce: Pkce = {
  name: "tidal",
  authUrl: "https://login.tidal.com/authorize",
  tokenUrl: "https://auth.tidal.com/v1/oauth2/token",
  clientId: config.tidal,
  scope: "user.read playlists.read playlists.write search.read",
};

const get = async (path: string, init: RequestInit = {}) =>
  call(path.startsWith("https:") ? path : API + path, await token(pkce), {
    ...init,
    headers: { Accept: JSON_API, "Content-Type": JSON_API, ...init.headers },
  });
const post = (path: string, body: unknown) =>
  get(path, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });

let country: string | undefined;
async function cc(): Promise<string> {
  country ??= (await get("/users/me")).data?.attributes?.country ?? "US";
  return `countryCode=${country}`;
}

/** All `data` entries of a paged collection. */
async function pages(path: string): Promise<any[]> {
  const data = [];
  for (let next: string | undefined = path; next;) {
    const page = await get(next);
    data.push(...page.data);
    next = page.links?.next;
  }
  return data;
}

/** Map a track document with included artists and albums. */
function toFound(doc: any): Found[] {
  const included = new Map<string, any>(
    (doc.included ?? []).map((r: any) => [r.type + r.id, r]),
  );
  const names = (r: any, rel: string): string[] =>
    (r.relationships?.[rel]?.data ?? [])
      .map((ref: any) => included.get(ref.type + ref.id)?.attributes)
      .map((a: any) => a?.name ?? a?.title)
      .filter(Boolean);
  return doc.data.map((r: any) => ({
    id: r.id,
    title: r.attributes.title,
    artist: names(r, "artists").join(", "),
    album: names(r, "albums")[0],
    isrc: r.attributes.isrc,
    link: `https://tidal.com/track/${r.id}`,
  }));
}

/** Read tracks by ID, 20 at a time, in the order of `ids`. */
async function tracks(ids: string[]): Promise<Found[]> {
  const found: Found[] = [];
  for (let i = 0; i < ids.length; i += 20) {
    const filter = ids
      .slice(i, i + 20)
      .map((id) => `&filter[id]=${id}`)
      .join("");
    found.push(
      ...toFound(
        await get(`/tracks?${await cc()}&include=artists,albums${filter}`),
      ),
    );
  }
  const byId = new Map(found.map((t) => [t.id, t]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

export const tidal: Service = {
  id: "tidal",
  label: "TIDAL",
  icon: "M12.012 3.992L8.008 7.996 4.004 3.992 0 7.996 4.004 12l4.004-4.004L12.012 12l-4.004 4.004 4.004 4.004 4.004-4.004L12.012 12l4.004-4.004-4.004-4.004zM16.042 7.996l3.979-3.979L24 7.996l-3.979 3.979z",
  signedIn: () => load(pkce.name) !== null,
  signIn: () => authorize(pkce),
  signOut: () => save(pkce.name, null),

  async playlists() {
    const all = await pages(`/playlists?${await cc()}&filter[owners.id]=me`);
    return all.map((p) => ({
      id: p.id,
      name: p.attributes.name,
      count: p.attributes.numberOfItems,
    }));
  },

  async read(id) {
    const meta = await get(`/playlists/${id}?${await cc()}`);
    const refs = await pages(
      `/playlists/${id}/relationships/items?${await cc()}`,
    );
    const ids = refs.filter((r) => r.type === "tracks").map((r) => r.id);
    return {
      name: meta.data.attributes.name,
      source: `https://tidal.com/playlist/${id}`,
      tracks: await tracks(ids),
    };
  },

  async find(track) {
    if (track.isrc) {
      const doc = await get(
        `/tracks?${await cc()}&include=artists,albums&filter[isrc]=${track.isrc}`,
      );
      if (doc.data.length) return toFound(doc);
    }
    const query = encodeURIComponent(`${track.title} ${track.artist}`);
    const doc = await get(
      `/searchResults?${await cc()}&include=tracks&filter[query]=${query}`,
    );
    const ids = (doc.included ?? [])
      .filter((r: any) => r.type === "tracks")
      .map((r: any) => r.id);
    return tracks(ids.slice(0, 5));
  },

  async create(name, ids) {
    const playlist = await post("/playlists", {
      data: {
        type: "playlists",
        attributes: {
          name,
          description: "Made with polyphony",
          accessType: "UNLISTED",
        },
      },
    });
    const id = playlist.data.id;
    for (let i = 0; i < ids.length; i += 50) {
      const data = ids
        .slice(i, i + 50)
        .map((track) => ({ id: track, type: "tracks" }));
      await post(`/playlists/${id}/relationships/items`, { data });
    }
    return `https://tidal.com/playlist/${id}`;
  },
};
