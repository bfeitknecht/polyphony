# polyphony

A playlist converter and sharer at [polyphony.0xbf.ch](https://polyphony.0xbf.ch). It is a static
single-page app. Everything runs in the browser: there is no server code and no database.

- Sign in to Spotify, TIDAL or YouTube Music, list your playlists and read the tracks of one.
- Convert a playlist to another service. polyphony matches each track by ISRC first (Spotify and
  TIDAL), then by normalized title and artist with a simple score. Each track shows "matched", "low
  confidence" or "not found". polyphony adds the matched and low-confidence tracks to a new private
  playlist.
- Share a playlist as a link and a QR code. The link holds the full track list (see below). A visitor
  opens it, picks a service, signs in and imports the playlist. Each track also has search links for
  Spotify, TIDAL, YouTube Music, Apple Music, Deezer, Amazon Music and SoundCloud. These work without
  a sign-in.
- Export a playlist as Markdown (copy it or download a `.md` file) or as CSV with the columns `title`,
  `artist`, `album` and `isrc`. Import tools such as TuneMyMusic or Soundiiz read the CSV file. Use
  them for services that polyphony cannot write to, for example Apple Music.

Apple Music has no API module: its API needs the paid Apple Developer Program and a new developer
token at least every 6 months.

## Development

The tools come from `flake.nix` (direnv loads it). Then:

```sh
bun install
just serve   # http://127.0.0.1:8080/ with live reload
just test    # bun test
just check   # prettier --check and tsc (strict)
just build   # writes dist/
```

## Set up the developer apps

Each service needs a developer app. The client IDs are public values. Put them in `src/config.ts`.
The page hides a service with an empty client ID.
There are no secrets: Spotify and TIDAL use the Authorization Code flow with PKCE for a public client,
YouTube uses the Google Identity Services token client. Tokens stay in the `localStorage` of the browser.

Use these URLs. Spotify does not accept `localhost`: use `127.0.0.1`.

| Use        | Redirect URI (Spotify, TIDAL) | JavaScript origin (Google)  |
| ---------- | ----------------------------- | --------------------------- |
| Production | `https://polyphony.0xbf.ch/`  | `https://polyphony.0xbf.ch` |
| Local dev  | `http://127.0.0.1:8080/`      | `http://127.0.0.1:8080`     |

### Spotify

1. Open the [Spotify developer dashboard](https://developer.spotify.com/dashboard) and create an app.
   Select "Web API".
2. Add the two redirect URIs above.
3. Copy the client ID to `spotify` in `src/config.ts`.
4. A new app is on the Personal tier: the app owner needs Spotify Premium, and only the owner and
   up to five users that you add in "User Management" can sign in.

### TIDAL

1. Open the [TIDAL developer dashboard](https://developer.tidal.com/dashboard) and create an app.
2. Add the two redirect URIs above.
3. Give the app the scopes `user.read`, `playlists.read`, `playlists.write` and `search.read`.
4. Copy the client ID to `tidal` in `src/config.ts`.

The TIDAL API (`openapi.tidal.com/v2`) and its token endpoint allow browser requests (CORS) from
other origins, so TIDAL works without a server.

### Google (YouTube Music)

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and enable the
   "YouTube Data API v3".
2. Set up the OAuth consent screen (External) with the scope `https://www.googleapis.com/auth/youtube`.
   While the app is in "Testing", only the test users that you add can sign in.
3. Create an OAuth client ID of the type "Web application". Add the two JavaScript origins above.
   The token client uses a pop-up, so it needs no redirect URI.
4. Copy the client ID to `google` in `src/config.ts`.

polyphony needs no YouTube API key: all requests use the token of the signed-in user.

The YouTube API has a default quota of 10,000 units per day. A search costs 100 units and an insert
50, so one conversion of n tracks costs up to 100n + 50(n + 1) units: about 65 tracks per day. The
page shows the cost before you convert and stops with a clear message when the quota is used up.

## Share links

This format is a fixed contract. The exhib gallery makes these links in Python.

```
https://polyphony.0xbf.ch/?to=<service>#v1.<payload>
```

- `to` is optional: `spotify`, `tidal` or `youtube`. It selects that destination.
- `<payload>` is base64url without padding of raw DEFLATE (no zlib header) of UTF-8 JSON.
  Browser: `CompressionStream("deflate-raw")`. Python: `zlib.compressobj(9, zlib.DEFLATED, -15)`,
  JSON with `separators=(",", ":")` and `ensure_ascii=False`.
- The JSON:

  ```
  {"name": string, "source"?: https URL, "tracks": [{"title": string, "artist": string, "album"?: string, "isrc"?: string}]}
  ```

  Optional keys are left out when they are empty. Unknown keys are ignored. A payload that does not
  decode, or that has no tracks, gives a clear error message.

The payload is in the URL fragment, so the browser does not send it to the server. A QR code holds at
most about 2,900 characters. For a longer link, the page shows the link only and says why.

Python example:

```python
import base64, json, zlib

def share_link(playlist: dict, to: str | None = None) -> str:
    data = json.dumps(playlist, separators=(",", ":"), ensure_ascii=False).encode()
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    payload = base64.urlsafe_b64encode(c.compress(data) + c.flush()).rstrip(b"=").decode()
    return f"https://polyphony.0xbf.ch/{f'?to={to}' if to else ''}#v1.{payload}"
```

## Deploy

`just release` tags the version in `package.json`. The tag starts `.github/workflows/publish-image.yaml`. It builds the `Dockerfile` and pushes
`ghcr.io/bfeitknecht/polyphony:<tag>`. The image serves `dist/` with static-web-server on port 8080.
Run it as a Knative service:

```sh
kn service create polyphony --image ghcr.io/bfeitknecht/polyphony:<tag> --port 8080 -n whimsy
```

## License

MIT. See `LICENSE`.
