import type { Shared } from "./types";

/** A heading with the name (a link to the source, if known), then one numbered line per track. */
export function markdown(p: Shared): string {
  const heading = p.source ? `# [${p.name}](${p.source})` : `# ${p.name}`;
  const lines = p.tracks.map(
    (t, i) =>
      `${i + 1}. ${t.artist} - ${t.title}${t.album ? ` (${t.album})` : ""}`,
  );
  return [heading, "", ...lines, ""].join("\n");
}

/** CSV (RFC 4180) with the columns title, artist, album, isrc. Import tools such as TuneMyMusic read it. */
export function csv(p: Shared): string {
  const cell = (s = "") =>
    /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  const rows = p.tracks.map((t) =>
    [t.title, t.artist, t.album, t.isrc].map(cell).join(","),
  );
  return ["title,artist,album,isrc", ...rows, ""].join("\r\n");
}
