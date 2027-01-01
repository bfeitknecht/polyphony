import { expect, test } from "bun:test";
import {
  clean,
  decode,
  encode,
  link,
  playlistRef,
  readPlaylistKey,
} from "../src/share";

test("playlist links use validated IDs without tracking data", () => {
  for (const source of [
    "https://open.spotify.com/playlist/abc?si=test",
    "https://tidal.com/playlist/abc",
    "https://www.youtube.com/playlist?list=abc&si=tracking",
  ]) {
    const ref = playlistRef(source)!;
    expect(ref.key).toBe(`p/${ref.service}/abc`);
    expect(readPlaylistKey(ref.key)).toEqual(ref);
  }
  expect(
    playlistRef("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=abc"),
  ).toBeUndefined();
  for (const key of [
    "p/spotify/a/b",
    "p/youtube/abc&x=123",
    "p/tidal/..",
    "p/unknown/abc",
  ])
    expect(() => readPlaylistKey(key)).toThrow();
});

// The test vector from exhib (Python zlib, raw DEFLATE).
const vector =
  "https://polyphony.0xbf.ch/#v1.bY29asMwFEZfRdyhtGDin2BKPbrQhJRkKM1UOsjyTSUiW0b3OmCM38ybXyzy1A5dz3cO3witbBAKOJkfzaL25oYQAbneqxVr5o6KOHYdthvqHJvLsFGuiTsrB2uIY1mpNNuGhr1UV4LiawQ2bNd6j4M49DWKxw9sJDF6rEWWpPlT8KXn0AfrU6MoUYaEVmyrvgk0_Tcy5FUYd-X5-JzmSf6SZDBFv49vy6ytqI3Sfx_el7mlIHjxIF4dTN_THQ";

test("decode the exhib test vector", async () => {
  const p = await decode(new URL(vector).hash);
  expect(p.name).toBe("Night drive");
  expect(p.source).toBe("https://open.spotify.com/playlist/abc123");
  expect(p.tracks).toHaveLength(2);
  expect(p.tracks[1]).toMatchObject({
    title: "Fühl dich",
    artist: "Künstler & Co",
  });
});

test("encode and decode give the same playlist", async () => {
  const p = await decode(new URL(vector).hash);
  expect(await decode(await encode(p))).toEqual(p);
});

test("link adds the destination", async () => {
  const url = await link(
    { name: "x", tracks: [{ title: "a", artist: "b" }] },
    "https://polyphony.0xbf.ch/",
    "tidal",
  );
  expect(url).toStartWith("https://polyphony.0xbf.ch/?to=tidal#v1.");
});

test("clean drops empty and unknown keys", () => {
  const p = clean({
    name: "n",
    source: "",
    extra: 1,
    tracks: [{ title: "t", artist: "a", album: "", isrc: "X", id: 3 }],
  });
  expect(p).toEqual({
    name: "n",
    tracks: [{ title: "t", artist: "a", isrc: "X" }],
  });
  expect(JSON.stringify(p)).toBe(
    '{"name":"n","tracks":[{"title":"t","artist":"a","isrc":"X"}]}',
  );
});

test("clean refuses a source that is not https", () => {
  expect(
    clean({
      name: "n",
      source: "javascript:alert(1)",
      tracks: [{ title: "t", artist: "a" }],
    }).source,
  ).toBeUndefined();
});

test("bad links give clear errors", async () => {
  await expect(decode("#v1.%%%")).rejects.toThrow("does not decode");
  await expect(decode("#v2.abc")).rejects.toThrow("does not decode");
  const empty = new Uint8Array(
    await new Response(
      new Blob([new TextEncoder().encode('{"name":"n","tracks":[]}')])
        .stream()
        .pipeThrough(new CompressionStream("deflate-raw")),
    ).arrayBuffer(),
  );
  await expect(
    decode(
      `v1.${empty.toBase64({ alphabet: "base64url", omitPadding: true })}`,
    ),
  ).rejects.toThrow("no tracks");
});
