import type { Found, Track } from "./types";

export type Status = "matched" | "low" | "missing";
export type Match = { status: Status; score: number; found?: Found };

/** Lower case, no accents, no text in brackets, no " - Remastered ..." suffix, no punctuation. */
export function normalize(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(
      / - .*\b(remaster(ed)?|version|edit|mix|live|mono|stereo)\b.*$/,
      " ",
    )
    .replace(/\b(feat|ft)\b.*$/, " ")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const words = (s: string) => new Set(normalize(s).split(" ").filter(Boolean));

/** Word overlap: 2|A∩B|/(|A|+|B|), or |A∩B|/min(|A|,|B|) when `loose` (for artist lists). */
function similar(a: string, b: string, loose = false): number {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  const shared = [...x].filter((w) => y.has(w)).length;
  return loose
    ? shared / Math.min(x.size, y.size)
    : (2 * shared) / (x.size + y.size);
}

/** 1 for the same ISRC, else a weighted title and artist similarity from 0 to 1. */
export function score(track: Track, found: Found): number {
  if (
    track.isrc &&
    found.isrc &&
    track.isrc.toUpperCase() === found.isrc.toUpperCase()
  )
    return 1;
  return (
    0.65 * similar(track.title, found.title) +
    0.35 * similar(track.artist, found.artist, true)
  );
}

/** The best candidate and its status: matched from 0.8, low confidence from 0.5. */
export function pick(track: Track, candidates: Found[]): Match {
  let best: Match = { status: "missing", score: 0 };
  for (const found of candidates) {
    const s = score(track, found);
    if (s > best.score)
      best = {
        status: s >= 0.8 ? "matched" : s >= 0.5 ? "low" : "missing",
        score: s,
        found,
      };
  }
  if (best.status === "missing") delete best.found;
  return best;
}
