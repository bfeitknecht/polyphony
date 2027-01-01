import { expect, test } from "bun:test";
import { extract } from "../src/public";
import { playlistRef } from "../src/share";

const read = (source: string, html: string) =>
  extract(playlistRef(source)!, html);
const json = (attributes: string, data: unknown, start = "") =>
  `<script ${attributes}>${start}${JSON.stringify(data)}${start && ";"}</script>`;

test("Spotify", () => {
  const trackList = [
    {
      uri: "spotify:track:4QG821wLPARz7sGVqHvEev",
      title: "A </b> title",
      subtitle: "One,\u00a0Two",
    },
    { uri: "spotify:local:x", title: "Local", subtitle: "Me" },
  ];
  const state = { data: { entity: { name: "bootleg", trackList } } };
  const html = json('id="__NEXT_DATA__"', { props: { pageProps: { state } } });
  expect(read("https://open.spotify.com/playlist/abc", html)).toEqual({
    name: "bootleg",
    source: "https://open.spotify.com/playlist/abc",
    tracks: [
      {
        title: "A </b> title",
        artist: "One, Two",
        link: "https://open.spotify.com/track/4QG821wLPARz7sGVqHvEev",
      },
      { title: "Local", artist: "Me" },
    ],
  });
});

test("YouTube", () => {
  const lockupViewModel = {
    contentId: "dQw4w9WgXcQ",
    contentType: "LOCKUP_CONTENT_TYPE_VIDEO",
    metadata: {
      lockupMetadataViewModel: {
        title: { content: "Artist - Song (Official Music Video)" },
        metadata: {
          contentMetadataViewModel: {
            metadataRows: [
              { metadataParts: [{ text: { content: "Channel" } }] },
            ],
          },
        },
      },
    },
  };
  const data = {
    metadata: { playlistMetadataRenderer: { title: "Hits" } },
    contents: [{ lockupViewModel }],
  };
  const html =
    "<script>var x = 1;</script>" + json("", data, "var ytInitialData = ");
  const list = read("https://www.youtube.com/playlist?list=abc", html);
  expect(list.name).toBe("Hits");
  expect(list.tracks).toEqual([
    {
      title: "Song",
      artist: "Artist",
      link: "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
    },
  ]);
});

test("Apple Music", () => {
  const song = {
    title: "Song",
    artistName: "Artist",
    contentDescriptor: { kind: "song", identifiers: { storeAdamID: "123" } },
  };
  const html =
    json('type="application/ld+json"', { name: "Hits" }) +
    json('id="serialized-server-data"', { data: [{ items: [song] }] });
  const list = read("https://music.apple.com/ch/playlist/hits/pl.u-abc", html);
  expect(list).toEqual({
    name: "Hits",
    source: "https://music.apple.com/ch/playlist/pl.u-abc",
    tracks: [
      {
        title: "Song",
        artist: "Artist",
        link: "https://music.apple.com/us/song/123",
      },
    ],
  });
});

test("TIDAL", () => {
  const html = `<h1 class="media-album"><a>Pop &amp; Hits</a></h1>
    <list-item product-id="123" product-type="track"><span slot="title">It&#39;s</span>
    <span slot="artist"><a>One</a>, <a>Two</a></span></list-item>`;
  const list = read("https://tidal.com/browse/playlist/abc", html);
  expect(list.name).toBe("Pop & Hits");
  expect(list.tracks).toEqual([
    { title: "It's", artist: "One, Two", link: "https://tidal.com/track/123" },
  ]);
});

test("a private or changed page has no tracks", () => {
  for (const source of [
    "https://open.spotify.com/playlist/abc",
    "https://www.youtube.com/playlist?list=abc",
    "https://music.apple.com/us/playlist/x/pl.abc",
    "https://tidal.com/playlist/abc",
  ])
    expect(() => read(source, "<html></html>")).toThrow("no tracks");
});
