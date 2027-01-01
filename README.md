# polyphony

Share songs and convert playlists at [polyphony.0xbf.ch](https://polyphony.0xbf.ch). It is a static
single-page app. Everything runs in the browser: there is no server code and no database.

- Paste a public HTTPS song link and press Enter. Copy the link or select the QR code to save it
  as SVG. No sign-in is necessary.
- The browser requests song details from Spotify, YouTube, Apple Music or SoundCloud. It checks
  Wikidata for related recordings and Apple Music for the same artist and title. These services
  receive the public ID or song details. Select a service to open a direct match. A magnifying glass
  searches that service. If the title is missing, enter the title and artist to find matches.
  Different versions can share a title.
- Sign in to Spotify, TIDAL or YouTube Music, list your playlists and read the tracks of one.
- Convert a playlist to another service. polyphony matches each track by ISRC first (Spotify and
  TIDAL), then by normalized title and artist with a simple score. Each track shows "matched", "low
  confidence" or "not found". polyphony adds the matched and low-confidence tracks to a new private
  playlist.
- Share a Spotify, YouTube or TIDAL playlist by [ID](docs/share-links.md). The recipient needs access
  to the original playlist. **Load tracks** reads the current tracks after sign-in when the service
  is configured. Each track also has search links for
  Spotify, TIDAL, YouTube Music, Apple Music, Deezer, Amazon Music, SoundCloud, Bandcamp, Qobuz,
  Pandora, Audiomack and Yandex Music. These work without
  a sign-in.
- Export a playlist as Markdown (copy it or download a `.md` file) or as CSV with the columns `title`,
  `artist`, `album` and `isrc`. Import tools such as TuneMyMusic or Soundiiz read the CSV file. Use
  them for services that polyphony cannot write to, for example Apple Music.

Apple Music supports public lookup only. Playlist conversion needs a paid Apple Developer account.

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

For an existing service, run `kn service update polyphony --image ghcr.io/bfeitknecht/polyphony:<tag> -n whimsy`.

## Documentation

- [Developer apps](docs/apps.md): client IDs for Spotify, TIDAL and YouTube Music
- [Share links](docs/share-links.md): the link format, a fixed contract with exhib

## License

MIT. See `LICENSE`.
