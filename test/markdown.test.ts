import { expect, test } from "bun:test";
import { markdown } from "../src/markdown";

test("markdown export", () => {
  const text = markdown({
    name: "Night drive",
    source: "https://open.spotify.com/playlist/abc123",
    tracks: [
      { title: "One", artist: "A", album: "First" },
      { title: "Two", artist: "B" },
    ],
  });
  expect(text).toBe("# [Night drive](https://open.spotify.com/playlist/abc123)\n\n1. A - One (First)\n2. B - Two\n");
  expect(markdown({ name: "x", tracks: [{ title: "t", artist: "a" }] })).toStartWith("# x\n");
});
