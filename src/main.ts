import qrcode from "qrcode-generator";
import { config } from "./config";
import { csv, markdown } from "./export";
import { pick } from "./match";
import { finish } from "./oauth";
import { spotify } from "./services/spotify";
import { tidal } from "./services/tidal";
import { youtube } from "./services/youtube";
import { decode, encode, playlistRef, readPlaylistKey } from "./share";
import { songSource } from "./song";
import {
  destinations,
  readSongKey,
  resolveSong,
  searches,
  songKey,
} from "./catalog";
import type { Service, Shared, Track } from "./types";

// Only the services with a client ID in config.ts.
const services = [spotify, tidal, youtube].filter(
  (s) => config[s.id === "youtube" ? "google" : s.id],
);
const labels = {
  matched: "matched",
  low: "low confidence",
  missing: "not found",
};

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
    if (!s.signedIn())
      li.append(
        button(`Sign in with ${s.label}`, () => signIn(s)),
        " to browse your playlists.",
      );
    else
      li.append(
        button(`Browse ${s.label} playlists`, () => library(s)),
        " ",
        button("Sign out", async () => {
          s.signOut();
          $("library").hidden = true;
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
  const form = $<HTMLFormElement>("song-form");
  input.addEventListener("input", (event) => {
    say("");
    if (event.inputType === "insertFromPaste" && input.validity.valid)
      form.requestSubmit();
  });
  form.onsubmit = (event) => {
    event.preventDefault();
    try {
      location.hash =
        playlistRef(input.value)?.key ??
        songKey(songSource(input.value).source);
    } catch (error) {
      say((error as Error).message);
    }
  };
}

async function showSong(source: string, known?: Track) {
  const hash = location.hash;
  say("Finding matches…");
  const song = await resolveSong(source, known);
  if (location.hash !== hash) return;
  say("");
  const key = songKey(song.source);
  const missing = $<HTMLFormElement>("missing");
  missing.hidden = !!song.title;
  missing.reset();
  missing.onsubmit = (event) => {
    event.preventDefault();
    const data = new FormData(missing);
    const title = String(data.get("title")).trim();
    const artist = String(data.get("artist")).trim();
    location.hash = `${key}?${new URLSearchParams({ title, artist })}`;
  };
  $("song-name").textContent = song.title || "Song";
  $("artist").textContent = [song.artist, song.year]
    .filter(Boolean)
    .join(" · ");
  $("listen").replaceChildren(
    ...destinations(song.links, song).map(({ name, href, search }) => {
      const a = anchor(search ? `Search ${name}` : name, href);
      a.title = search ? `Search ${name} for ${song.title}` : `Open in ${name}`;
      a.setAttribute("aria-label", a.title);
      if (search) a.className = "search";
      return a;
    }),
  );
  $("song").hidden = false;
  displayShare(
    "song-share",
    known
      ? `${key}?${new URLSearchParams({ title: known.title, artist: known.artist })}`
      : key,
  );
}

function showRemote(key: string) {
  const ref = readPlaylistKey(key);
  const service = [spotify, tidal, youtube].find((s) => s.id === ref.service)!;
  $("remote-name").textContent = `${service.label} playlist`;
  const actions = $("remote-actions");
  actions.replaceChildren(anchor(`Open in ${service.label}`, ref.source));
  if (services.includes(service))
    actions.append(
      button("Load tracks", async () => {
        if (!service.signedIn()) await signIn(service);
        if (service.signedIn()) await show(await service.read(ref.id));
      }),
    );
  $("remote").hidden = false;
  displayShare("remote-share", key);
}

/** Show a playlist or song. Keep the fragment across reloads and sign-in. */
async function show(p: Shared, keep = false): Promise<void> {
  if (p.song && p.source) return showSong(p.source, p.tracks[0]);
  if (keep) {
    const fragment = playlistRef(p.source ?? "")?.key ?? (await encode(p));
    history.replaceState(
      null,
      "",
      `${location.pathname}${location.search}#${fragment}`,
    );
  }
  current = p;
  say("");
  $("remote").hidden = true;
  $("playlist").hidden = false;
  $("share-out").hidden = true;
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
  const key =
    playlistRef(playlist.source ?? "")?.key ?? (await encode(playlist));
  if (current !== playlist) return;
  displayShare("playlist-share", key);
}

function displayShare(parent: string, key: string) {
  const url = `${location.origin}/#${key}`;
  $(parent).append($("share-out"));
  $<HTMLInputElement>("share-link").value = url;
  const qr = $<HTMLAnchorElement>("qr");
  try {
    const code = qrcode(0, "L");
    code.addData(url);
    code.make();
    const svg = code.createSvgTag({
      cellSize: 4,
      margin: 16,
    });
    qr.href = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    qr.querySelector("img")!.src = qr.href;
    qr.hidden = false;
    $("qr-note").textContent = "";
  } catch {
    qr.hidden = true;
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
  say("");
  current = null;
  for (const id of ["song", "playlist", "remote", "library"])
    $(id).hidden = true;
  $("composer").hidden = !!location.hash;
  if (!location.hash) return;
  try {
    const key = location.hash.slice(1);
    if (key.startsWith("p/")) showRemote(key);
    else if (key.startsWith("v1.")) await show(await decode(key));
    else {
      const [id, query] = key.split("?", 2);
      const fields = new URLSearchParams(query);
      const title = fields.get("title")?.trim().slice(0, 150);
      const artist = fields.get("artist")?.trim().slice(0, 150) ?? "";
      await showSong(readSongKey(id!), title ? { title, artist } : undefined);
    }
  } catch (error) {
    $("composer").hidden = false;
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
