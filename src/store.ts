// The shared songs and playlists, in one SQLite file.
import { Database } from "bun:sqlite";
import { clean } from "./share";
import type { Shared } from "./types";

/** The file stops growing here. Anybody can save, so the volume needs a limit. */
const MAX_BYTES = 1024 ** 3;

export class Store {
  private db: Database;

  constructor(path: string) {
    this.db = new Database(path, { create: true, strict: true });
    this.db.run("PRAGMA journal_mode = WAL");
    this.db.run("PRAGMA busy_timeout = 5000");
    this.db.run(`CREATE TABLE IF NOT EXISTS links (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) WITHOUT ROWID`);
  }

  /** The same content always gets the same ID. */
  save(input: unknown): string {
    const data = JSON.stringify(clean(input));
    const hash = new Bun.CryptoHasher("sha256")
      .update(data)
      .digest("base64")
      .replace(/[^a-zA-Z0-9]/g, "");
    for (let length = 8; ; length++) {
      const id = hash.slice(0, length);
      const known = this.data(id);
      if (known === data) return id;
      if (known) continue;
      const { bytes } = this.db
        .query<{ bytes: number }, []>(
          "SELECT page_count * page_size AS bytes FROM pragma_page_count, pragma_page_size",
        )
        .get()!;
      if (bytes > MAX_BYTES) throw new Error("The link storage is full.");
      this.db
        .query("INSERT OR IGNORE INTO links (id, data) VALUES (?, ?)")
        .run(id, data);
      return id;
    }
  }

  read(id: string): Shared | null {
    return JSON.parse(this.data(id) ?? "null");
  }

  private data(id: string): string | undefined {
    return this.db
      .query<{ data: string }, [string]>("SELECT data FROM links WHERE id = ?")
      .get(id)?.data;
  }
}
