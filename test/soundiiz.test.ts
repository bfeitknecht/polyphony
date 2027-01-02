import { expect, test } from "bun:test";
import { payload } from "../src/soundiiz";

test("Soundiiz gets the name and at most 200 tracks", () => {
  const track = {
    title: "September",
    artist: "Earth, Wind & Fire",
    isrc: "USSM17800845",
    link: "https://tidal.com/track/1",
  };
  const tracks = [track, ...Array(250).fill({ title: "x", artist: "" })];
  const body = payload({ name: "Party", tracks }, "apple")!;
  expect(body.title).toBe("Party");
  expect(body.destination).toBe("applemusicapp");
  expect(body.tracklist).toHaveLength(200);
  expect(body.tracklist.slice(0, 2)).toEqual([
    {
      title: "September",
      artists: ["Earth, Wind & Fire"],
      isrc: "USSM17800845",
    },
    { title: "x" },
  ]);
  expect(payload({ name: "Party", tracks }, "constructor")).toBeUndefined();
});
