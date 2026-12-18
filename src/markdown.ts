import type { Shared } from "./types";

/** A heading with the name (a link to the source, if known), then one numbered line per track. */
export function markdown(p: Shared): string {
  const heading = p.source ? `# [${p.name}](${p.source})` : `# ${p.name}`;
  const lines = p.tracks.map((t, i) => `${i + 1}. ${t.artist} - ${t.title}${t.album ? ` (${t.album})` : ""}`);
  return [heading, "", ...lines, ""].join("\n");
}
