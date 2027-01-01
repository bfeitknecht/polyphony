# Share links

## Provider IDs

- `#y/<id>` opens YouTube. `#m/<id>` opens YouTube Music. Both use a single YouTube entry.
- `#s/<id>`, `#a/<id>`, `#t/<id>`, `#d/<id>` and `#z/<id>` use Spotify, Apple Music (US),
  TIDAL, Deezer and Amazon Music track IDs.
- `#url/<encoded URL>` preserves other public HTTPS links. Share only public URLs.
- `#c/`, `#r/`, `#b/`, `#u/` and `#x/` identify SoundCloud, Pandora, Bandcamp, Audiomack
  and Yandex Music tracks. Song keys can end in `?title=<title>&artist=<artist>` for details
  entered by the sender. Both fields use URL form encoding.
- `#p/<service>/<id>` opens a Spotify, TIDAL or YouTube playlist. The service controls access.
  Changes to the original playlist also change what the recipient sees.

The browser resolves IDs on each visit. The Whimsy service needs no persistent volume.

## Playlist snapshots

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
   {"name": string, "source"?: https URL, "song"?: true, "tracks": [{"title": string, "artist": string, "album"?: string, "isrc"?: string}]}
  ```

  Set `song` to `true` for a single song. A one-track playlist without this flag stays a playlist.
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
