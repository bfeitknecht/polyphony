// Dev server with live reload. It listens on 127.0.0.1: Spotify does not accept "localhost" redirect URIs.
import index from "./src/index.html";

const server = Bun.serve({ hostname: "127.0.0.1", port: 3000, routes: { "/": index }, development: true });
console.log(`audiopoly: ${server.url}`);
