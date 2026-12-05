import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  parseEmbedHtml,
  normalizeEmbedTrack,
  getEmbedTracks,
  getEmbedTrack
} from '../../src/integrations/spotifyEmbed.js';

const entity = {
  type: 'playlist',
  name: 'My Mix',
  subtitle: 'wim',
  coverArt: { sources: [{ url: 'https://i.scdn.co/x.jpg', width: 300 }] },
  trackList: [
    {
      uri: 'spotify:track:abc123',
      title: 'Song A',
      subtitle: 'Artist 1, Artist 2',
      duration: 1000
    },
    { uri: 'spotify:episode:ep1', title: 'Podcast', subtitle: 'Show', duration: 2000 }
  ]
};

function nextDataPage(data) {
  const json = JSON.stringify({ props: { pageProps: { state: { data: { entity: data } } } } });
  return `<html><body><script id="__NEXT_DATA__" type="application/json">${json}</script></body></html>`;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('parseEmbedHtml', () => {
  it('reads the __NEXT_DATA__ script', () => {
    expect(parseEmbedHtml(nextDataPage(entity))?.name).toBe('My Mix');
  });

  it('reads the base64 initial-state script', () => {
    const b64 = Buffer.from(JSON.stringify({ data: { entity } })).toString('base64');
    const html = `<html><body><script id="initial-state" type="text/plain">${b64}</script></body></html>`;
    expect(parseEmbedHtml(html)?.trackList).toHaveLength(2);
  });

  it('returns null for pages without data', () => {
    expect(parseEmbedHtml('<html><body></body></html>')).toBeNull();
    expect(parseEmbedHtml(undefined)).toBeNull();
  });
});

describe('normalizeEmbedTrack', () => {
  it('maps a track entry', () => {
    expect(normalizeEmbedTrack(entity.trackList[0])).toEqual({
      spotifyId: 'abc123',
      title: 'Song A',
      artists: ['Artist 1', 'Artist 2'],
      durationMs: 1000,
      spotifyUrl: 'https://open.spotify.com/track/abc123'
    });
  });

  it('skips non-track entries', () => {
    expect(normalizeEmbedTrack(entity.trackList[1])).toBeNull();
  });
});

describe('fetching', () => {
  it('returns normalized tracks from an embed page', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, text: async () => nextDataPage(entity) }))
    );
    const tracks = await getEmbedTracks('playlist', 'pl1');
    expect(tracks.map((t) => t.spotifyId)).toEqual(['abc123']);
  });

  it('returns null when the request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 404 }))
    );
    expect(await getEmbedTracks('playlist', 'pl1')).toBeNull();
  });

  it('rejects ids that are not alphanumeric without fetching', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(await getEmbedTrack('../evil')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reads a single track with an artists array', async () => {
    const track = { uri: 'spotify:track:t1', name: 'Solo', artists: [{ name: 'X' }], duration: 5 };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, text: async () => nextDataPage(track) }))
    );
    expect(await getEmbedTrack('t1')).toMatchObject({
      spotifyId: 't1',
      title: 'Solo',
      artists: ['X']
    });
  });
});
