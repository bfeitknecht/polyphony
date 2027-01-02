# Developer apps

Each service needs a developer app. The client IDs are public values. Put them in `src/config.ts`.
The page hides a service with an empty client ID.
There are no secrets: Spotify and TIDAL use the Authorization Code flow with PKCE for a public client,
YouTube uses the Google Identity Services token client. Tokens stay in the `localStorage` of the browser.

Use these URLs. Google and TIDAL need the exact port, so sign in on port 8080 during development. The live site
has no port. Spotify does not accept `localhost`: use `127.0.0.1`.

| Use        | Redirect URI (Spotify, TIDAL) | JavaScript origin (Google)  |
| ---------- | ----------------------------- | --------------------------- |
| Production | `https://polyphony.0xbf.ch/`  | `https://polyphony.0xbf.ch` |
| Local dev  | `http://127.0.0.1:8080/`      | `http://127.0.0.1:8080`     |

## Spotify

1. Open the [Spotify developer dashboard](https://developer.spotify.com/dashboard) and create an app.
   Select "Web API".
2. Add the two redirect URIs above.
3. Copy the client ID to `spotify` in `src/config.ts`.
4. A new app is on the Personal tier: the app owner needs Spotify Premium, and only the owner and
   up to five users that you add in "User Management" can sign in.

## TIDAL

1. Open the [TIDAL developer dashboard](https://developer.tidal.com/dashboard) and create an app.
2. Add the two redirect URIs above.
3. Give the app the scopes `user.read`, `playlists.read`, `playlists.write` and `search.read`.
4. Copy the client ID to `tidal` in `src/config.ts`.
5. The app starts in development with limits. TIDAL approves an app for production on request.

The TIDAL API (`openapi.tidal.com/v2`) and its token endpoint allow browser requests (CORS) from
other origins, so TIDAL works without a server.

## Google (YouTube Music)

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project and enable the
   "YouTube Data API v3".
2. Set up the OAuth consent screen (External) with the scope `https://www.googleapis.com/auth/youtube`.
   While the app is in "Testing", only the test users that you add can sign in. Select "Publish app" to let
   everybody sign in. Google then shows a warning ("unverified app") and allows 100 users in total. More users
   need the verification of Google.
3. Create an OAuth client ID of the type "Web application". Add the two JavaScript origins above.
   The token client uses a pop-up, so it needs no redirect URI.
4. Copy the client ID to `google` in `src/config.ts`.

polyphony needs no YouTube API key: all requests use the token of the signed-in user.

The YouTube API has two default quotas per day for all visitors together: 100 searches, and 10,000 units for
the rest. An insert costs 50 units. One conversion needs one search for each track, so polyphony converts 100
tracks per day at most. The page shows the cost before you convert and stops with a clear message when the quota
is used up. "Import to" (Soundiiz) has no such limit.
