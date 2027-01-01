import { expect, test } from "bun:test";
import { decode, encode } from "../src/share";
import { songSource } from "../src/song";
import { directLinks, readSongKey, songKey, releaseYear } from "../src/catalog";

test("show the earliest known release year and omit missing dates", () => {
  expect(releaseYear(["2021-01-01", undefined, "1987-08-01T00:00:00Z"])).toBe(
    "1987",
  );
  expect(releaseYear([null, "", "unknown", "19870"])).toBeUndefined();
});

test("share provider IDs and reject malformed keys", () => {
  for (const key of [
    "m/dQw4w9WgXcQ",
    "s/4PTG3Z6ehGkBFwjybzWkR8",
    "a/123",
    "t/123",
    "d/123",
    "z/B0DZTSF3YS",
  ]) {
    expect(songKey(readSongKey(key))).toBe(key);
  }
  const fallback = "https://soundcloud.com/test/one?x=123";
  expect(readSongKey(songKey(fallback))).toBe(
    "https://soundcloud.com/test/one",
  );
  for (const key of [
    "s/123",
    "y/../../bad",
    "a/123?x=1",
    "url/javascript:alert(1)",
  ])
    expect(() => readSongKey(key)).toThrow();
});

test("show one YouTube link and only valid catalog URLs", () => {
  const source = "https://music.youtube.com/watch?v=dQw4w9WgXcQ";
  const row = (property: string, id: string) => ({
    p: { value: `http://www.wikidata.org/prop/direct/${property}` },
    id: { value: id },
  });
  const links = directLinks(source, [
    row("P1651", "12345678901"),
    row("P2207", "4PTG3Z6ehGkBFwjybzWkR8"),
    row("P2724", "../bad"),
    row("P10110", "javascript:alert(1)"),
  ]);
  expect([...links]).toEqual([
    ["YouTube", source],
    ["Spotify", "https://open.spotify.com/track/4PTG3Z6ehGkBFwjybzWkR8"],
  ]);
});

test("strip tracking and playlist parameters from song links", () => {
  const video = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
  expect(songSource("https://youtu.be/dQw4w9WgXcQ?si=abc")).toEqual(
    songSource(video),
  );
  expect(songSource(`${video}&list=123`).source).toBe(video);
  expect(songSource("https://music.youtube.com/watch?v=dQw4w9WgXcQ").api).toBe(
    songSource(video).api,
  );
  const track = "track/4cOdK2wGLETKBW3PvgPWqT";
  expect(
    songSource(`https://open.spotify.com/intl-de/${track}?si=a`).source,
  ).toBe(`https://open.spotify.com/${track}`);
  expect(
    songSource("https://music.apple.com/ch/album/name/321?i=123").source,
  ).toBe("https://music.apple.com/ch/song/123");
  expect(songSource("https://soundcloud.com/name/track?si=x").source).toBe(
    "https://soundcloud.com/name/track",
  );
});

test("reject invalid links and never fetch an unknown host", () => {
  for (const input of [
    "javascript:alert(1)",
    "https://a@host.com/",
    "https://youtube.com/playlist?list=a",
    "https://open.spotify.com/album/abc",
  ])
    expect(() => songSource(input)).toThrow();
  expect(
    songSource("https://open.spotify.com.example.org/song").api,
  ).toBeUndefined();
  expect(songSource("https://tidal.com/track/123").api).toBeUndefined();
});

test("preserve song details without changing one-track playlists", async () => {
  const playlist = {
    name: "Song",
    source: "https://tidal.com/track/123",
    tracks: [{ title: "Song", artist: "Bär & Co" }],
  };
  expect(await decode(await encode(playlist))).toEqual(playlist);
  const song = { ...playlist, song: true as const };
  expect(await decode(await encode(song))).toEqual(song);
});
