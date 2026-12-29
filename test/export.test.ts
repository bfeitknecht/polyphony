import { expect, test } from "bun:test";
import { csv, markdown } from "../src/export";

test("markdown export", () => {
  const text = markdown({
    name: "Night drive",
    source: "https://open.spotify.com/playlist/abc123",
    tracks: [
      { title: "One", artist: "A", album: "First" },
      { title: "Two", artist: "B" },
    ],
  });
  expect(text).toBe(
    "# [Night drive](https://open.spotify.com/playlist/abc123)\n\n1. A - One (First)\n2. B - Two\n",
  );
  expect(
    markdown({ name: "x", tracks: [{ title: "t", artist: "a" }] }),
  ).toStartWith("# x\n");
});

test("csv export quotes cells with commas and quotes", () => {
  const text = csv({
    name: "x",
    tracks: [{ title: 'Say "Hi", now', artist: "A", isrc: "X1" }],
  });
  expect(text).toBe('title,artist,album,isrc\r\n"Say ""Hi"", now",A,,X1\r\n');
});
