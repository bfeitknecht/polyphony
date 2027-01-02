// Serves the page, stores the share links, reads public playlists and hands playlists to Soundiiz. Sign-in, matching and conversion run in the browser.
import index from "./index.html";
import privacy from "./privacy.html";
import { readPublic } from "./public";
import { playlistRef } from "./share";
import { importPage, payload } from "./soundiiz";
import { Store } from "./store";

const WINDOW = 10 * 60_000;
const PER_ADDRESS = 60;

export function serve(store: Store, options: { port: number; host: string }) {
  const requests = new Map<string, number>();
  const timer = setInterval(() => requests.clear(), WINDOW);
  timer.unref();
  const problem = (status: number, message: string) =>
    Response.json({ message }, { status });
  /** Count the request. False when this address sent too many. */
  const allowed = (request: Request, server: Bun.Server<unknown>) => {
    // Traefik sets X-Real-Ip.
    const address =
      request.headers.get("X-Real-Ip") ??
      server.requestIP(request)?.address ??
      "";
    const count = (requests.get(address) ?? 0) + 1;
    requests.set(address, count);
    return count <= PER_ADDRESS;
  };
  const busy = () =>
    problem(429, "Too many requests. Try again in 10 minutes.");

  return Bun.serve({
    port: options.port,
    hostname: options.host,
    development: process.env.NODE_ENV !== "production",
    // About 3,000 tracks.
    maxRequestBodySize: 512 * 1024,
    routes: {
      "/": index,
      "/privacy": privacy,
      "/:id": index,
      "/api/links": {
        async POST(request, server) {
          // Another site cannot send this type without a CORS permission.
          if (request.headers.get("Content-Type") !== "application/json")
            return problem(415, "Send JSON.");
          if (!allowed(request, server)) return busy();
          try {
            return Response.json({ id: store.save(await request.json()) });
          } catch (error) {
            return problem(400, (error as Error).message);
          }
        },
      },
      "/api/links/:id": {
        GET(request) {
          const shared = store.read(request.params.id);
          return shared
            ? Response.json(shared)
            : problem(404, "This link does not exist.");
        },
      },
      // A plain link: the browser goes on to the page of Soundiiz.
      "/api/links/:id/import": {
        async GET(request, server) {
          const shared = store.read(request.params.id);
          if (!shared) return problem(404, "This link does not exist.");
          const to = new URL(request.url).searchParams.get("to");
          const body = payload(shared, to ?? "");
          if (!body) return problem(400, "Unknown service.");
          if (!allowed(request, server)) return busy();
          try {
            return new Response(null, {
              status: 303,
              headers: {
                Location: await importPage(body),
                "Cache-Control": "no-store",
              },
            });
          } catch (error) {
            console.error((error as Error).message);
            return problem(
              502,
              "Soundiiz does not answer. Try again in a minute.",
            );
          }
        },
      },
      "/api/playlist": {
        async GET(request, server) {
          const url = new URL(request.url).searchParams.get("url");
          const ref = playlistRef(url ?? "");
          if (!ref) return problem(400, "This is not a playlist link.");
          if (!allowed(request, server)) return busy();
          try {
            return Response.json(await readPublic(ref));
          } catch (error) {
            console.error(`${ref.source}: ${(error as Error).message}`);
            return problem(
              404,
              `Cannot read this ${ref.label} playlist. It is private or does not exist.`,
            );
          }
        },
      },
    },
    fetch: () => problem(404, "Not found."),
  });
}

if (import.meta.main) {
  const server = serve(new Store(process.env.DATABASE ?? "data/polyphony.db"), {
    port: Number(process.env.PORT ?? 8080),
    // Spotify does not accept "localhost" redirect URIs.
    host: process.env.HOST ?? "127.0.0.1",
  });
  process.on("SIGTERM", () => process.exit());
  console.log(`polyphony: ${server.url}`);
}
