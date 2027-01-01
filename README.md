# polyphony

Share songs and convert playlists at [polyphony.0xbf.ch](https://polyphony.0xbf.ch). Sign-in,
matching and conversion run in the browser. One Bun process serves the page and keeps the share links in SQLite.

- Paste a public HTTPS song link, or type it and press Enter. Copy the link or select the QR code to save it
  as SVG. No sign-in is necessary.
- The browser requests song details from Spotify, YouTube, Apple Music or SoundCloud. It checks
  Wikidata for related recordings and Apple Music for the same artist and title. These services
  receive the public ID or song details. Select a service to open a direct match. Links that start
  with **Search** open a search on that service. If the title is missing, enter the title and artist to find matches.
  Different versions can share a title.
- Sign in to Spotify, TIDAL or YouTube Music with its logo at the top of the page. The logo is bright
  when you are signed in. Select it again to sign out. Then select one of your playlists.
- Convert a playlist to another service. polyphony matches each track by ISRC first (Spotify and
  TIDAL), then by normalized title and artist with a simple score. Each track shows "matched", "low
  confidence" or "not found". polyphony adds the matched and low-confidence tracks to a new private
  playlist.
- Paste the link of a public playlist from Spotify, Apple Music, YouTube or TIDAL. No sign-in is necessary. The server
  reads the page that the service shows to everybody. Spotify and YouTube show the first 100 tracks there. These pages
  are not an official API and can change (`src/public.ts`). A private playlist needs the sign-in.
- Share the [link](docs/share-links.md) of a song or playlist. It is ready when the page opens. The recipient sees
  the tracks without a sign-in. Each track has a direct link to its own service and search links for the others:
  Spotify, Apple Music, YouTube Music, TIDAL, SoundCloud and Bandcamp.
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

The site is a Knative service in `whimsy`. The links are in the folder `polyphony` of the shared volume
`whimsy-data`. There is no backup.
Without the volume the server does not start.

```nu
# once for all of whimsy
r#'{"apiVersion":"v1","kind":"PersistentVolumeClaim","metadata":{"name":"whimsy-data","namespace":"whimsy"},
"spec":{"accessModes":["ReadWriteOnce"],"storageClassName":"local-path-nvme1","resources":{"requests":{"storage":"10Gi"}}}}'# | kubectl create -f -
# the first deployment (kn service create takes the same options)
(kn service update polyphony -n whimsy --image ghcr.io/bfeitknecht/polyphony:<tag>
  --mount /data=pvc:whimsy-data/polyphony --node-selector kubernetes.io/hostname=rbpi --scale-max 1
  --request cpu=10m,memory=64Mi --limit memory=256Mi)
# a new version
kn service update polyphony -n whimsy --image ghcr.io/bfeitknecht/polyphony:<tag>
```

## Documentation

- [Developer apps](docs/apps.md): client IDs for Spotify, TIDAL and YouTube Music
- [Share links](docs/share-links.md): the link format, a fixed contract with exhib

## License

MIT. See `LICENSE`.
