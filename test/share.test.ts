import { expect, test } from "bun:test";
import { clean, playlistRef } from "../src/share";

test("playlist links use validated IDs without tracking data", () => {
  for (const source of [
    "https://open.spotify.com/playlist/abc?si=test",
    "https://tidal.com/playlist/abc",
    "https://www.youtube.com/playlist?list=abc&si=tracking",
  ]) {
    const ref = playlistRef(source)!;
    expect(ref.id).toBe("abc");
    expect(playlistRef(ref.source)).toEqual(ref);
  }
  expect(
    playlistRef("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=abc"),
  ).toBeUndefined();
  for (const source of [
    "https://open.spotify.com/playlist/a/b",
    "https://tidal.com/playlist/..",
    "https://example.com/playlist/abc",
  ])
    expect(playlistRef(source)).toBeUndefined();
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

test("clean keeps a track link only for a known catalog", () => {
  const link = (link: string) =>
    clean({ tracks: [{ title: "t", link }] }).tracks[0]!.link;
  const good = "https://open.spotify.com/track/4PTG3Z6ehGkBFwjybzWkR8";
  expect(link(good)).toBe(good);
  for (const bad of [
    "javascript:alert(1)",
    "https://example.com/track/1",
    "https://open.spotify.com/track/../redirect",
  ])
    expect(link(bad)).toBeUndefined();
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

test("clean rejects an empty playlist", () => {
  expect(() => clean({ tracks: [] })).toThrow("no tracks");
});
