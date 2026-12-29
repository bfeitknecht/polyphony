# polyphony

GitHub is `origin`. Push there. The knot is a mirror. Run `just release` and `just admin` only on request.

## Boundaries

- Everything runs in the browser. Do not add server code, a database or a secret.
- Client IDs in `src/config.ts` are public. Tokens stay in `localStorage`.
- The [share link format](docs/share-links.md) is a fixed contract with exhib. Old links must keep working.
- The page shows the YouTube quota cost before it converts.

## Finish

- Run `just fmt`, then `just check`. CI runs the same checks.
- Look at changes with `just serve`. Check a phone width. Report which services you tested.
