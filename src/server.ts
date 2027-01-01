// Serves the page and stores the share links. Sign-in, matching and conversion run in the browser.
import index from "./index.html";
import { Store } from "./store";

const WINDOW = 10 * 60_000;
const PER_ADDRESS = 60;

export function serve(store: Store, options: { port: number; host: string }) {
  const saves = new Map<string, number>();
  const timer = setInterval(() => saves.clear(), WINDOW);
  timer.unref();
  const problem = (status: number, message: string) =>
    Response.json({ message }, { status });

  return Bun.serve({
    port: options.port,
    hostname: options.host,
    development: process.env.NODE_ENV !== "production",
    // About 3,000 tracks.
    maxRequestBodySize: 512 * 1024,
    routes: {
      "/": index,
      "/:id": index,
      "/api/links": {
        async POST(request, server) {
          // Another site cannot send this type without a CORS permission.
          if (request.headers.get("Content-Type") !== "application/json")
            return problem(415, "Send JSON.");
          // Traefik sets X-Real-Ip.
          const address =
            request.headers.get("X-Real-Ip") ??
            server.requestIP(request)?.address ??
            "";
          const count = (saves.get(address) ?? 0) + 1;
          if (count > PER_ADDRESS)
            return problem(429, "Too many links. Try again in 10 minutes.");
          saves.set(address, count);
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
