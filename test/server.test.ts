import { afterAll, expect, test } from "bun:test";
import { serve } from "../src/server";
import { Store } from "../src/store";

const server = serve(new Store(":memory:"), { port: 0, host: "127.0.0.1" });
afterAll(() => server.stop(true));

const post = (
  body: unknown,
  address = "192.0.2.1",
  type = "application/json",
) =>
  fetch(new URL("/api/links", server.url), {
    method: "POST",
    headers: { "Content-Type": type, "X-Real-Ip": address },
    body: JSON.stringify(body),
  });
const playlist = {
  name: "Night drive",
  tracks: [{ title: "Fühl dich", artist: "Künstler & Co" }],
};

test("a visitor reads the stored playlist, and the same playlist keeps its ID", async () => {
  const { id } = await (await post(playlist)).json();
  expect(id).toMatch(/^[a-zA-Z0-9]{8}$/);
  const again = await post({ ...playlist, extra: "dropped" });
  expect(await again.json()).toEqual({ id });
  const read = await fetch(new URL(`/api/links/${id}`, server.url));
  expect(await read.json()).toEqual(playlist);
  const page = await fetch(new URL(`/${id}`, server.url));
  expect(page.headers.get("Content-Type")).toStartWith("text/html");
});

test("the privacy page is not a share link", async () => {
  const page = await fetch(new URL("/privacy", server.url));
  expect(await page.text()).toContain("<h2>Privacy</h2>");
});

test("refuse bad input, other types and unknown links", async () => {
  expect((await post({ name: "empty", tracks: [] })).status).toBe(400);
  expect((await post(playlist, "192.0.2.1", "text/plain")).status).toBe(415);
  const missing = await fetch(new URL("/api/links/unknown", server.url));
  expect(missing.status).toBe(404);
  const name = "x".repeat(600 * 1024);
  const large = await post({ ...playlist, name }).catch(() => null);
  expect(large?.ok ?? false).toBe(false);
});

test("limit the links of one address", async () => {
  for (let i = 0; i < 60; i++) await post(playlist, "192.0.2.2");
  expect((await post(playlist, "192.0.2.2")).status).toBe(429);
  expect((await post(playlist, "192.0.2.3")).status).toBe(200);
});
