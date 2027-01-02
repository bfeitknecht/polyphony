# Share links

## Stored links

`https://polyphony.0xbf.ch/<id>` opens a song or a playlist. The server keeps the title, the artist, the album,
the ISRC and the track link of each track. A visitor sees the tracks without a sign-in.

- polyphony stores a song or playlist when you open it, also a private playlist. Anybody with the link can read it.
- The link is a copy. A later change of the playlist gives a new link. The same content gives the same link.
- `POST /api/links` stores the JSON below and returns `{"id": string}`. `GET /api/links/<id>` returns the JSON.
- Limits: 512 KiB for each link (about 3,000 tracks), 60 links in 10 minutes for each address and 1 GiB in total.

## Gallery links

Museum reads a playlist with `GET /api/links/<id>`. When the gallery publishes a mixtape, it sends
the JSON below to `POST /api/links`. The page and QR code use `https://polyphony.0xbf.ch/<id>`.
The service links add `?to=spotify`, `?to=tidal` or `?to=youtube` to select the destination.
Museum maps the `url` field of a track to `link` in the API.

## Earlier gallery links

Polyphony can read the following format. It stores the playlist and replaces the address with a short link.

```
https://polyphony.0xbf.ch/?to=<service>#v1.<payload>
```

- `to` is optional: `spotify`, `tidal` or `youtube`. It selects that destination.
- `<payload>` is base64url without padding of raw DEFLATE (no zlib header) of UTF-8 JSON.
  Python: `zlib.compressobj(9, zlib.DEFLATED, -15)`, JSON with `separators=(",", ":")` and `ensure_ascii=False`.

## JSON

```
{"name": string, "source"?: https URL, "song"?: true, "tracks": [{"title": string, "artist": string, "album"?: string, "isrc"?: string, "link"?: https URL}]}
```

Set `song` to `true` for a single song. A one-track playlist without this flag stays a playlist.
`link` opens the track in its own service. Only links to known catalogs stay.
Optional keys are left out when they are empty. Unknown keys are ignored. A playlist without tracks gives an error.
