import { expect, test } from "bun:test";
import { decode, encode } from "../src/share";
import { songSource } from "../src/song";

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
