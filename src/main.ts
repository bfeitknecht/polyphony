import qrcode from "qrcode-generator";
import { config } from "./config";
import { csv, markdown } from "./export";
import { pick } from "./match";
import { finish } from "./oauth";
import { spotify } from "./services/spotify";
import { tidal } from "./services/tidal";
import { youtube } from "./services/youtube";
import { clean, decode, playlistRef } from "./share";
import { MAX } from "./soundiiz";
import { songSource } from "./song";
import { destinations, identify, resolveSong } from "./catalog";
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
/** Counts the opened pages. A slow answer for an older page is dropped. */
let view = 0;

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const destination = () =>
  services.find((s) => s.id === $<HTMLSelectElement>("destination").value);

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

let noticeTimer: Timer;
/** Confirm an action for a moment at the bottom of the window. */
function notice(text: string): void {
  $("notice").textContent = text;
  $("notice").classList.add("on");
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => $("notice").classList.remove("on"), 2500);
}

function logo(path: string): SVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const shape = document.createElementNS(svg.namespaceURI, "path");
  shape.setAttribute("d", path);
  svg.append(shape);
  return svg as SVGElement;
}

/** Show one logo for each service (bright when signed in) and a list of playlists for each signed-in service. */
function renderServices(): void {
  $("accounts").replaceChildren(
    ...services.map((s) => {
      const signedIn = s.signedIn();
      const b = button("", async () => {
        if (signedIn) s.signOut();
        else await s.signIn();
        renderServices();
        if (signedIn) notice(`Signed out of ${s.label}`);
        else if (s.signedIn()) notice(`Signed in to ${s.label}`);
      });
      b.title = signedIn ? `Sign out of ${s.label}` : `Sign in with ${s.label}`;
      b.setAttribute("aria-label", b.title);
      b.classList.toggle("on", signedIn);
      b.append(logo(s.icon));
      return b;
    }),
  );
  $("libraries").replaceChildren(
    ...services.filter((s) => s.signedIn()).map(library),
  );
  layout();
}

function library(s: Service): HTMLElement {
  const name = `${s.label} playlists`;
  const select = el("select", "", { "aria-label": name }) as HTMLSelectElement;
  const first = el("option", `${name}…`, { value: "" });
  select.append(first);
  select.disabled = true;
  select.onchange = async () => {
    if (!select.value) return;
    select.disabled = true;
    const turn = begin();
    say("Loading the playlist…");
    try {
      const playlist = await s.read(select.value);
      if (turn === view) await show(playlist);
    } catch (error) {
      if (turn === view) fail(error);
    } finally {
      select.disabled = false;
    }
  };
  s.playlists()
    .then((lists) => {
      select.append(
        ...lists.map((p) =>
          el(
            "option",
            p.count === undefined ? p.name : `${p.name} (${p.count})`,
            { value: p.id },
          ),
        ),
      );
      if (!lists.length) first.textContent = `No ${name}`;
      select.disabled = !lists.length;
    })
    .catch(fail);
  return select;
}

/** Show an error. The sign-in can be over, so draw the accounts again. */
function fail(error: unknown): void {
  const shown = $("libraries").childElementCount;
  if (shown !== services.filter((s) => s.signedIn()).length) renderServices();
  say((error as Error).message);
}

/** The start page shows the link field. With a sign-in it stays on top of each page. */
function layout(): void {
  const home = ["song", "remote", "playlist"].every((id) => $(id).hidden);
  $("about").hidden = !home;
  $("composer").hidden = !home && !services.some((s) => s.signedIn());
}

/** Clear the page for something new. */
function begin(): number {
  current = null;
  say("");
  for (const id of ["song", "remote", "playlist", "contents", "share-out"])
    $(id).hidden = true;
  layout();
  return ++view;
}

function setupSong(): void {
  const input = $<HTMLInputElement>("url");
  const form = $<HTMLFormElement>("song-form");
  input.addEventListener("input", (event) => {
    say("");
    if (event.inputType === "insertFromPaste" && input.validity.valid)
      form.requestSubmit();
  });
  form.onsubmit = async (event) => {
    event.preventDefault();
    try {
      await openLink(input.value);
      input.value = "";
    } catch (error) {
      fail(error);
    }
  };
}

/** Open a link of a music service. */
async function openLink(input: string): Promise<void> {
  const ref = playlistRef(input);
  if (!ref) return showSong(songSource(input).source);
  const service = services.find((s) => s.id === ref.service);
  const turn = begin();
  say("Loading the playlist…");
  // The sign-in reads all tracks. Spotify can refuse the playlists of others: then use the public page.
  const own = service?.signedIn()
    ? await service.read(ref.id).catch(() => null)
    : null;
  if (turn !== view) return;
  if (own?.tracks.length) return show(own);
  const response = await fetch(
    `/api/playlist?${new URLSearchParams({ url: ref.source })}`,
  );
  const body = await response.json();
  if (turn !== view) return;
  if (response.ok) {
    await show(body);
    if (body.tracks.length >= 100)
      say(
        `A public ${ref.label} playlist stops at 100 tracks here.${service && !service.signedIn() ? " Sign in to read all." : ""}`,
      );
    return;
  }
  if (response.status !== 404 || !service || service.signedIn())
    throw new Error(body.message);
  say("This playlist is private or does not exist.");
  // The sign-in comes back to this address.
  const address = `/?${new URLSearchParams({ open: ref.source })}`;
  if (location.pathname + location.search !== address)
    history.pushState(null, "", address);
  $("remote-name").textContent = `${service.label} playlist`;
  $("remote-actions").replaceChildren(
    button(`Sign in with ${service.label} to read it`, async () => {
      await service.signIn();
      renderServices();
      if (service.signedIn()) await openLink(ref.source);
    }),
    anchor(`Open in ${service.label}`, ref.source),
  );
  $("remote").hidden = false;
  layout();
}

/** Show a song. `id` is its share link, if it has one. */
async function showSong(
  source: string,
  known?: Track,
  id?: string,
): Promise<void> {
  const turn = begin();
  say("Finding matches…");
  const song = await resolveSong(source, known);
  if (turn !== view) return;
  say("");
  const missing = $<HTMLFormElement>("missing");
  missing.hidden = !!song.title;
  missing.reset();
  missing.onsubmit = (event) => {
    event.preventDefault();
    const data = new FormData(missing);
    const title = String(data.get("title")).trim();
    const artist = String(data.get("artist")).trim();
    void showSong(source, { title, artist }).catch(fail);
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
  layout();
  if (!song.title) return;
  const { title, artist } = song;
  await share(
    {
      name: title,
      source: song.source,
      song: true,
      tracks: [{ title, artist }],
    },
    id,
  );
}

/** Show a playlist or song. `id` is its share link, if it has one. */
async function show(p: Shared, id?: string): Promise<void> {
  if (p.song && p.source) return showSong(p.source, p.tracks[0], id);
  begin();
  current = p;
  const ref = playlistRef(p.source ?? "");
  const count = `${p.tracks.length} ${p.tracks.length === 1 ? "track" : "tracks"}`;
  $("name").textContent = p.name;
  $("source").replaceChildren(
    count,
    ...(p.source
      ? [" · ", anchor(ref ? `Open in ${ref.label}` : p.source, p.source)]
      : []),
  );
  const rows = p.tracks.map((t) => {
    const li = el("li");
    const name = t.link && identify(t.link)?.label;
    const links = new Map(name ? [[name, t.link!]] : []);
    const find = el("span", "", { class: "find" });
    find.append(
      ...destinations(links, t).map(({ name, href, search }) => {
        const a = anchor(name, href);
        a.title = search ? `Search ${name}` : `Open in ${name}`;
        return a;
      }),
    );
    li.append(
      el("span", [t.artist, t.title].filter(Boolean).join(" - ")),
      el("span", "", { class: "result" }),
      find,
    );
    return li;
  });
  $("tracks").replaceChildren(...rows);
  $("progress").textContent = "";
  // Soundiiz adds the tracks to the account of the visitor. The service that has the playlist opens it.
  const form = $<HTMLFormElement>("import");
  const service = form.querySelector("select")!;
  const to = new URLSearchParams(location.search).get("to");
  service.value = to ?? "";
  if (!service.value)
    service.value = ref?.service === "apple" ? "spotify" : "apple";
  service.onchange = () => {
    const origin = service.value === ref?.service;
    $("import-label").textContent = origin ? "Open in" : "Import to";
    $("import-button").textContent = origin ? "Open" : "Import";
    $("import-note").textContent = origin
      ? "The original playlist is here."
      : `Soundiiz opens and adds ${p.tracks.length > MAX ? `the first ${MAX} tracks` : "the tracks"} to your own account. It is free.`;
  };
  service.onchange(new Event("change"));
  form.onsubmit = (event) => {
    if (service.value !== ref?.service) return;
    event.preventDefault();
    window.open(ref.source, "_blank", "noopener");
  };
  // A conversion to the same service only makes a copy.
  const targets = services.filter((s) => s.id !== ref?.service);
  const select = $<HTMLSelectElement>("destination");
  select.replaceChildren(
    ...targets.map((s) => el("option", s.label, { value: s.id })),
  );
  if (to && targets.some((s) => s.id === to)) select.value = to;
  $("conversion").hidden = !targets.length;
  showCost();
  $("playlist").hidden = $("contents").hidden = false;
  layout();
  await share(p, id);
}

function showCost(): void {
  const s = destination();
  $("cost").textContent = (current && s?.cost?.(current.tracks.length)) ?? "";
}

async function convert(): Promise<void> {
  const playlist = current;
  const s = destination();
  if (!playlist || !s) return;
  if (s.max && playlist.tracks.length > s.max)
    throw new Error(
      `polyphony can convert ${s.max} tracks to ${s.label}. Use "Import to" for this playlist.`,
    );
  if (!s.signedIn()) {
    // The sign-in comes back to this URL: keep the destination in it.
    const url = new URL(location.href);
    url.searchParams.set("to", s.id);
    history.replaceState(null, "", url);
    await s.signIn();
    renderServices();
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
    // Show what polyphony found only when it can be wrong.
    const found =
      match.status === "low"
        ? `: ${match.found!.artist} - ${match.found!.title}`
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

/** Store the song or playlist, show its link and put it in the address bar. */
async function share(p: Shared, id?: string): Promise<void> {
  const turn = view;
  if (!id) {
    const response = await fetch("/api/links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(clean(p)),
    });
    const body = await response.json().catch(() => null);
    if (turn !== view) return;
    if (!response.ok || !body?.id)
      throw new Error(`No share link: ${body?.message ?? response.status}`);
    id = String(body.id);
    const path = `/${id}`;
    // Replace an address that only led here: a sign-in or a link of the gallery.
    if (location.search || location.hash)
      history.replaceState(null, "", path + keep());
    else if (location.pathname !== path) history.pushState(null, "", path);
  }
  const url = `${location.origin}/${id}`;
  $<HTMLInputElement>("share-link").value = url;
  const code = qrcode(0, "L");
  code.addData(url);
  code.make();
  const svg = code.createSvgTag({ cellSize: 4, margin: 16 });
  const qr = $<HTMLAnchorElement>("qr");
  qr.href = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  qr.querySelector("img")!.src = qr.href;
  $<HTMLFormElement>("import").action = `/api/links/${id}/import`;
  $("share-out").hidden = false;
}

/** The destination of a gallery link stays in the address. */
function keep(): string {
  const to = new URLSearchParams(location.search).get("to");
  return to ? `?${new URLSearchParams({ to })}` : "";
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

/** Open what the address says. */
async function open(): Promise<void> {
  const turn = begin();
  for (const select of $("libraries").querySelectorAll("select"))
    select.value = "";
  const id = location.pathname.slice(1);
  const link = new URLSearchParams(location.search).get("open");
  try {
    if (id) {
      $("composer").hidden = true;
      const response = await fetch(`/api/links/${encodeURIComponent(id)}`);
      const body = await response.json();
      if (turn !== view) return;
      if (!response.ok) throw new Error(body.message);
      await show(body, id);
    } else if (location.hash) await show(await decode(location.hash));
    else if (link) await openLink(link);
  } catch (error) {
    layout();
    fail(error);
  }
}

function on(id: string, action: () => Promise<unknown>): void {
  const b = $<HTMLButtonElement>(id);
  b.onclick = () => run(b, action);
}

async function start(): Promise<void> {
  const before = services.filter((s) => s.signedIn());
  const error = await finish();
  const added = services.find((s) => s.signedIn() && !before.includes(s));
  if (added) notice(`Signed in to ${added.label}`);
  setupSong();
  renderServices();
  $("destination").onchange = showCost;
  on("convert", convert);
  on("copy-link", async () => {
    await navigator.clipboard.writeText(
      $<HTMLInputElement>("share-link").value,
    );
    notice("Link copied");
  });
  on("copy-md", async () => {
    await navigator.clipboard.writeText(markdown(current!));
    notice("Markdown copied");
  });
  on("download-md", () => download("text/markdown", "md", markdown(current!)));
  on("download-csv", () => download("text/csv", "csv", csv(current!)));
  addEventListener("popstate", open);
  await open();
  if (error) say(error);
}

start();
