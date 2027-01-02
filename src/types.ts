/** One track, as the share link and the Markdown export hold it. `link` opens it in its own service. */
export type Track = {
  title: string;
  artist: string;
  album?: string;
  isrc?: string;
  link?: string;
};

/** A playlist or song with its tracks. This is the JSON that a share link stands for. */
export type Shared = {
  name: string;
  source?: string;
  tracks: Track[];
  song?: true;
};

/** A track in a service catalog. `id` is what the service needs to add it. */
export type Found = Track & { id: string };

/** The same few functions for each music service. */
export type Service = {
  id: "spotify" | "tidal" | "youtube";
  label: string;
  /** The logo: an SVG path for a 24 by 24 view box, from Simple Icons. */
  icon: string;
  signedIn(): boolean;
  /** Spotify and TIDAL go to the sign-in page and come back with a redirect. */
  signIn(): Promise<void>;
  signOut(): void;
  playlists(): Promise<{ id: string; name: string; count?: number }[]>;
  read(id: string): Promise<Shared>;
  find(track: Track): Promise<Found[]>;
  /** Make a private playlist with the tracks. Returns its URL. */
  create(name: string, ids: string[]): Promise<string>;
  /** The most tracks of one conversion. */
  max?: number;
  /** A note on the API quota a conversion of `n` tracks uses. */
  cost?(n: number): string;
};
