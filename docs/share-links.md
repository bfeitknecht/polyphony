# Share links

## Stored links

`https://polyphony.0xbf.ch/<id>` opens a song or a playlist. The server keeps the title, the artist, the album,
the ISRC and the track link of each track. A visitor sees the tracks without a sign-in.

- polyphony stores a song or playlist when you open it, also a private playlist. Anybody with the link can read it.
- The link is a copy. A later change of the playlist gives a new link. The same content gives the same link.
- `POST /api/links` stores the JSON below and returns `{"id": string}`. `GET /api/links/<id>` returns the JSON.
- Limits: 512 KiB for each link (about 3,000 tracks), 60 links in 10 minutes for each address and 1 GiB in total.

## Links of the gallery

This format is a fixed contract. The exhib gallery makes these links in Python. polyphony stores the
playlist and replaces the address with a stored link.

```
https://polyphony.0xbf.ch/?to=<service>#v1.<payload>
```

- `to` is optional: `spotify`, `tidal` or `youtube`. It selects that destination.
- `<payload>` is base64url without padding of raw DEFLATE (no zlib header) of UTF-8 JSON.
  Python: `zlib.compressobj(9, zlib.DEFLATED, -15)`, JSON with `separators=(",", ":")` and `ensure_ascii=False`.

Python example:

```python
import base64, json, zlib

def share_link(playlist: dict, to: str | None = None) -> str:
    data = json.dumps(playlist, separators=(",", ":"), ensure_ascii=False).encode()
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    payload = base64.urlsafe_b64encode(c.compress(data) + c.flush()).rstrip(b"=").decode()
    return f"https://polyphony.0xbf.ch/{f'?to={to}' if to else ''}#v1.{payload}"
```

## JSON

```
{"name": string, "source"?: https URL, "song"?: true, "tracks": [{"title": string, "artist": string, "album"?: string, "isrc"?: string, "link"?: https URL}]}
```

Set `song` to `true` for a single song. A one-track playlist without this flag stays a playlist.
`link` opens the track in its own service. Only links to known catalogs stay.
Optional keys are left out when they are empty. Unknown keys are ignored. A playlist without tracks gives an error.
