import { expect, test } from "bun:test";
import { normalize, pick } from "../src/match";
import { parse } from "../src/services/youtube";

test("normalize removes accents, brackets, suffixes and punctuation", () => {
  expect(normalize("Fühl dich (feat. X)")).toBe("fuhl dich");
  expect(normalize("Song - Remastered 2011")).toBe("song");
  expect(normalize("Rock & Roll!")).toBe("rock and roll");
});

test("the same ISRC is a match", () => {
  const m = pick({ title: "a", artist: "b", isrc: "us1" }, [
    { id: "1", title: "other", artist: "c", isrc: "US1" },
  ]);
  expect(m).toMatchObject({ status: "matched", score: 1 });
});

test("pick the best title and artist", () => {
  const track = { title: "Fühl dich", artist: "Künstler & Co" };
  const m = pick(track, [
    { id: "1", title: "Something else", artist: "Nobody" },
    { id: "2", title: "Fuhl Dich - Remastered", artist: "Künstler" },
  ]);
  expect(m.status).toBe("matched");
  expect(m.found?.id).toBe("2");
});

test("a weak match is low confidence, no match is missing", () => {
  expect(
    pick({ title: "Blue Night Road", artist: "A" }, [
      { id: "1", title: "Blue Night", artist: "B" },
    ]).status,
  ).toBe("low");
  const none = pick({ title: "x", artist: "y" }, [
    { id: "1", title: "z", artist: "w" },
  ]);
  expect(none).toEqual({ status: "missing", score: 0 });
});

test("parse YouTube titles", () => {
  expect(parse("Artist - Song (Official Video)", "Label")).toEqual({
    artist: "Artist",
    title: "Song (Official Video)",
  });
  expect(parse("Song", "Artist - Topic")).toEqual({
    artist: "Artist",
    title: "Song",
  });
});
