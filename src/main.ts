import qrcode from "qrcode-generator";
import { config } from "./config";
import { csv, markdown } from "./export";
import { pick } from "./match";
import { finish } from "./oauth";
import { spotify } from "./services/spotify";
import { tidal } from "./services/tidal";
import { youtube } from "./services/youtube";
import { decode, encode, link } from "./share";
import { lookup, songSource } from "./song";
import type { Service, Shared } from "./types";

// Only the services with a client ID in config.ts.
const services = [spotify, tidal, youtube].filter(
  (s) => config[s.id === "youtube" ? "google" : s.id],
);
const labels = {
  matched: "matched",
  low: "low confidence",
  missing: "not found",
};
// Search pages need no sign-in, so each visitor can open each track, also on services without an API module.
const searches = [
  ["Spotify", "https://open.spotify.com/search/"],
  ["TIDAL", "https://tidal.com/search?q="],
  ["YouTube Music", "https://music.youtube.com/search?q="],
  ["YouTube", "https://www.youtube.com/results?search_query="],
  ["Apple Music", "https://music.apple.com/search?term="],
  ["Deezer", "https://www.deezer.com/search/"],
  ["Amazon Music", "https://music.amazon.com/search/"],
  ["SoundCloud", "https://soundcloud.com/search/sounds?q="],
] as const;

let current: Shared | null = null;

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const destination = () =>
  services.find((s) => s.id === $<HTMLSelectElement>("destination").value)!;

/** Make an element. Text goes in as text, never as HTML. */
function el(
  tag: string,
  text = "",
  attrs: Record<string, string> = {},
): HTMLElement {
  const e = document.createElement(tag);
  e.textContent = text;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
const anchor = (text: string, href: string) =>
  el("a", text, { href, target: "_blank", rel: "noopener" });

function say(text: string, url?: string): void {
  const message = $("message");
  message.replaceChildren(text, ...(url ? [" ", anchor(url, url)] : []));
  message.hidden = !text;
}

/** Run an action from a button. Disable the button while it runs. Show errors. */
async function run(
  b: HTMLButtonElement,
  action: () => Promise<unknown>,
): Promise<void> {
  b.disabled = true;
  try {
    await action();
  } catch (error) {
    say((error as Error).message);
  } finally {
    b.disabled = false;
  }
}

function button(
  text: string,
  action: () => Promise<unknown>,
): HTMLButtonElement {
  const b = el("button", text) as HTMLButtonElement;
  b.onclick = () => run(b, action);
  return b;
}

function renderServices(): void {
  const rows = services.map((s) => {
    const li = el("li");
    li.append(el("span", s.label));
    if (!s.signedIn()) li.append(button("Sign in", () => signIn(s)));
    else
      li.append(
        button("My playlists", () => library(s)),
        button("Sign out", async () => {
          s.signOut();
          renderServices();
        }),
      );
    return li;
  });
  $("services").replaceChildren(...rows);
}

async function signIn(s: Service): Promise<void> {
  await s.signIn();
  renderServices();
}

async function library(s: Service): Promise<void> {
  say("");
  const lists = await s.playlists();
  $("library-title").textContent = `${s.label}: my playlists`;
  const rows = lists.map((p) => {
    const li = el("li");
    const count = p.count === undefined ? "" : ` (${p.count})`;
    li.append(
      button(p.name + count, async () => show(await s.read(p.id), true)),
    );
    return li;
  });
  $("library-list").replaceChildren(
    ...(rows.length ? rows : [el("li", "No playlists.")]),
  );
  $("library").hidden = false;
}

function setupSong(): void {
  const input = $<HTMLInputElement>("url");
  const title = $<HTMLInputElement>("title");
  const artist = $<HTMLInputElement>("artist");
  const make = $<HTMLButtonElement>("make");
  $("song-form").oninput = () => {
    if ($("song").previousElementSibling === $("composer"))
      $("song").hidden = true;
    say("");
  };
  input.oninput = () => {
    title.value = artist.value = "";
    $("details").hidden = true;
    make.textContent = "Get link";
  };
  $("song-form").onsubmit = (event) => {
    event.preventDefault();
    void run(make, async () => {
      const { source, api } = songSource(input.value);
      if ($("details").hidden && api) {
        input.readOnly = true;
        say("Looking up the song…");
        try {
          const track = await lookup(api);
          title.value = track.title;
          artist.value = track.artist;
        } catch {
          // The provider can refuse a lookup. Keep manual entry available.
        } finally {
          input.readOnly = false;
        }
      }
      $("details").hidden = false;
      if (!title.value.trim()) {
        title.focus();
        throw new Error(
          "Enter the song title and artist, then select Get link.",
        );
      }
      const track = { title: title.value.trim(), artist: artist.value.trim() };
      await show(
        { song: true, source, name: track.title, tracks: [track] },
        true,
      );
      make.textContent = "Update link";
      if (!track.artist)
        say(
          "The link uses the title only. Add the artist for better searches.",
        );
    });
  };
}

/** Show a playlist or song. Keep the fragment across reloads and sign-in. */
async function show(p: Shared, keep = false): Promise<void> {
  const fragment = await encode(p);
  if (keep)
    history.replaceState(
      null,
      "",
      `${location.pathname}${location.search}#${fragment}`,
    );
  current = p;
  say("");
  $("song").hidden = !p.song;
  $("playlist").hidden = !!p.song;
  $("share-out").hidden = true;
  if (p.song) {
    const track = p.tracks[0]!;
    $("song-name").textContent = [track.artist, track.title]
      .filter(Boolean)
      .join(" — ");
    const query = encodeURIComponent(`${track.artist} ${track.title}`.trim());
    $("searches").replaceChildren(
      ...searches.map(([label, url]) => anchor(label, url + query)),
    );
    const listen = $("listen");
    listen.replaceChildren();
    if (p.source) {
      const source = songSource(p.source).source;
      const url = new URL(source);
      listen.append(anchor(`Open on ${url.hostname}`, source));
      if (url.hostname === "www.youtube.com")
        listen.append(
          anchor(
            "Open on YouTube Music",
            `https://music.youtube.com${url.pathname}${url.search}`,
          ),
        );
      if (url.hostname === "music.youtube.com")
        listen.append(
          anchor(
            "Open on YouTube",
            `https://www.youtube.com${url.pathname}${url.search}`,
          ),
        );
      listen.append(
        anchor("Find matches on Songlink", `https://song.link/${source}`),
      );
    }
    if (keep) $("composer").after($("song"));
    else $("composer").before($("song"));
    await share();
    return;
  }
  $("name").textContent = p.name;
  $("source").replaceChildren(p.source ? anchor(p.source, p.source) : "");
  const rows = p.tracks.map((t) => {
    const li = el("li");
    const query = encodeURIComponent(`${t.artist} ${t.title}`);
    const find = el("span", "", { class: "find" });
    find.append(...searches.map(([label, url]) => anchor(label, url + query)));
    li.append(
      el("span", `${t.artist} - ${t.title}`),
      el("span", "", { class: "result" }),
      find,
    );
    return li;
  });
  $("tracks").replaceChildren(...rows);
  $("progress").textContent = "";
  showCost();
}

function showCost(): void {
  const s = destination();
  $("cost").textContent =
    current && s.cost ? s.cost(current.tracks.length) : "";
}

async function convert(): Promise<void> {
  if (!current) return;
  const playlist = current;
  const s = destination();
  if (!s.signedIn()) {
    // Spotify and TIDAL come back to this URL after the sign-in: keep the destination in it.
    const url = new URL(location.href);
    url.searchParams.set("to", s.id);
    history.replaceState(null, "", url);
    await signIn(s);
    if (!s.signedIn()) return;
  }
  say("");
  const rows = [...$("tracks").children] as HTMLElement[];
  const count = { matched: 0, low: 0, missing: 0 };
  const ids: string[] = [];
  for (const [i, track] of playlist.tracks.entries()) {
    $("progress").textContent =
      `Matching ${i + 1} of ${playlist.tracks.length} on ${s.label}.`;
    const match = pick(track, await s.find(track));
    count[match.status]++;
    if (match.found) ids.push(match.found.id);
    const row = rows[i]!;
    row.dataset.status = match.status;
    const found = match.found
      ? `: ${match.found.artist} - ${match.found.title}`
      : "";
    row.querySelector(".result")!.textContent = labels[match.status] + found;
  }
  const summary = `${count.matched} matched, ${count.low} low confidence, ${count.missing} not found.`;
  $("progress").textContent = summary;
  if (!ids.length) throw new Error("No track matched. Nothing was created.");
  $("progress").textContent = `${summary} Creating the playlist on ${s.label}.`;
  const url = await s.create(playlist.name, ids);
  $("progress").textContent = summary;
  say(`Created on ${s.label}:`, url);
}

async function share(): Promise<void> {
  const playlist = current!;
  const url = await link(playlist, `${location.origin}/`);
  if (current !== playlist) return;
  $(playlist.song ? "song-share" : "playlist-share").append($("share-out"));
  $<HTMLInputElement>("share-link").value = url;
  try {
    const code = qrcode(0, "L");
    code.addData(url);
    code.make();
    $("qr").innerHTML = code.createSvgTag({
      cellSize: 4,
      margin: 16,
    });
    $("qr-note").textContent = "";
    $("download-qr").hidden = false;
  } catch {
    $("download-qr").hidden = true;
    $("qr").replaceChildren();
    $("qr-note").textContent =
      `The link has ${url.length} characters. That is too long for a QR code (the maximum is about 2,900). Share the link.`;
  }
  $("share-out").hidden = false;
}

async function download(
  type: string,
  extension: string,
  text: string,
): Promise<void> {
  el("a", "", {
    href: `data:${type};charset=utf-8,${encodeURIComponent(text)}`,
    download: `${current!.name.replace(/[^\p{L}\p{N}]+/gu, "-") || "playlist"}.${extension}`,
  }).click();
}

async function openFragment(): Promise<void> {
  if (!location.hash) return;
  try {
    await show(await decode(location.hash));
  } catch (error) {
    say((error as Error).message);
  }
}

function on(id: string, action: () => Promise<unknown>): void {
  const b = $<HTMLButtonElement>(id);
  b.onclick = () => run(b, action);
}

async function start(): Promise<void> {
  const error = await finish();
  setupSong();
  renderServices();
  const select = $<HTMLSelectElement>("destination");
  select.replaceChildren(
    ...services.map((s) => el("option", s.label, { value: s.id })),
  );
  const to = new URLSearchParams(location.search).get("to");
  if (services.some((s) => s.id === to)) select.value = to!;
  select.onchange = showCost;
  on("convert", convert);
  on("share", share);
  on("copy-link", async () => {
    await navigator.clipboard.writeText(
      $<HTMLInputElement>("share-link").value,
    );
    say("Link copied.");
  });
  on("download-qr", () => download("image/svg+xml", "svg", $("qr").innerHTML));
  on("copy-md", async () => {
    await navigator.clipboard.writeText(markdown(current!));
    say("Markdown copied.");
  });
  on("download-md", () => download("text/markdown", "md", markdown(current!)));
  on("download-csv", () => download("text/csv", "csv", csv(current!)));
  addEventListener("hashchange", openFragment);
  await openFragment();
  if (error) say(error);
}

start();
