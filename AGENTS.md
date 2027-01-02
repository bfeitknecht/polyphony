# polyphony

GitHub is `origin`. Push there. The knot is a mirror. Run `just release` and `just admin` only on request.

## Boundaries

- Sign-in, matching and conversion run in the browser. The server (`src/server.ts`) only serves the page, stores share links, reads public playlists and sends a playlist to Soundiiz when a visitor asks. No secrets.
- The server fetches only the four fixed addresses in `src/public.ts` and the one in `src/soundiiz.ts`. Never fetch a URL of a visitor.
- Anybody can write links: pass all input through `clean` (`src/share.ts`) and keep the limits.
- Client IDs in `src/config.ts` are public. Tokens stay in `localStorage`.
- The `#v1.` [link format](docs/share-links.md) is a fixed contract with exhib. These links and stored links must keep working.
- Keep `src/privacy.html` true when the data handling changes. Google links to it.
- The page shows the YouTube quota cost before it converts.

## Finish

- Run `just fmt`, then `just check`. CI runs the same checks.
- Look at changes with `just serve`. Check a phone width. Report which services you tested.
