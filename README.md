# polyphony

Share songs and convert playlists at [polyphony.0xbf.ch](https://polyphony.0xbf.ch). It is a static
single-page app. Everything runs in the browser: there is no server code and no database.

- Paste a public HTTPS song link and select **Get link**. The browser asks Spotify, YouTube,
  Apple Music or SoundCloud for song details. Check the title and artist. Enter missing details
  for other services. Select **Update link** after edits. Copy the link or download the QR code
  as SVG. No sign-in is necessary.
- Recipients can open the original link, find matches on Songlink or search eight services.
  Songlink gets the source URL only when you open its link. Matches depend on each catalog.
- Sign in to Spotify, TIDAL or YouTube Music, list your playlists and read the tracks of one.
- Convert a playlist to another service. polyphony matches each track by ISRC first (Spotify and
  TIDAL), then by normalized title and artist with a simple score. Each track shows "matched", "low
  confidence" or "not found". polyphony adds the matched and low-confidence tracks to a new private
  playlist.
- Share a playlist as a link and a QR code. The [link](docs/share-links.md) holds the full track list. A visitor
  opens it, picks a service, signs in and imports the playlist. Each track also has search links for
  Spotify, TIDAL, YouTube Music, Apple Music, Deezer, Amazon Music and SoundCloud. These work without
  a sign-in.
- Export a playlist as Markdown (copy it or download a `.md` file) or as CSV with the columns `title`,
  `artist`, `album` and `isrc`. Import tools such as TuneMyMusic or Soundiiz read the CSV file. Use
  them for services that polyphony cannot write to, for example Apple Music.

Apple Music has no API module: its API needs the paid Apple Developer Program and a new developer
token at least every 6 months.

## Develop

```sh
just serve             # http://127.0.0.1:8080 with live reload
just check             # everything CI runs: format, types, tests, build
just build --run       # build the image and start it
just release --patch   # tag the next version (or --minor, --major), CI publishes the image
```

## Deploy

The image serves `dist/` with static-web-server on port 8080. Run it as a Knative service:

```sh
kn service create polyphony --image ghcr.io/bfeitknecht/polyphony:<tag> --port 8080 -n whimsy
```

## Documentation

- [Developer apps](docs/apps.md): client IDs for Spotify, TIDAL and YouTube Music
- [Share links](docs/share-links.md): the link format, a fixed contract with exhib

## License

MIT. See `LICENSE`.
