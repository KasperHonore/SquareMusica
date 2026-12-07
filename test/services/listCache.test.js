import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const store = new Map();
vi.mock('../../src/persistence/db.js', () => ({
  db: {
    getListCache: vi.fn((key) => store.get(key) || null),
    setListCache: vi.fn((key, data, fetchedAt) => store.set(key, { data, fetchedAt })),
    getPlaylists: vi.fn(() => [])
  }
}));
vi.mock('../../src/integrations/youtube.js', () => ({
  getPlaylist: vi.fn(),
  withStableThumbnail: vi.fn((t) => t),
  normalizePlaylistUrl: vi.fn((url) => (url.includes('youtube.com') ? url : null))
}));
vi.mock('../../src/integrations/spotify.js', () => ({
  parseSpotifyUrl: vi.fn((url) => {
    const m = url.match(/spotify\.com\/(playlist|album)\/(\w+)/);
    return m ? { type: m[1], id: m[2] } : { type: null, id: null };
  }),
  getPublicPlaylistTracks: vi.fn(),
  getPublicAlbumTracks: vi.fn()
}));
vi.mock('../../src/utils/logger.js', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }
}));

import { getCachedList, refreshSavedPlaylists } from '../../src/services/listCache.js';
import { getPlaylist } from '../../src/integrations/youtube.js';
import { getPublicAlbumTracks } from '../../src/integrations/spotify.js';
import { db } from '../../src/persistence/db.js';

const NOW = new Date('2026-12-07T10:00:00Z').getTime();
const flush = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  store.clear();
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('getCachedList', () => {
  it('fetches and stores when nothing is cached', async () => {
    const fetcher = vi.fn(async () => [{ id: 1 }]);
    expect(await getCachedList('k', fetcher)).toEqual([{ id: 1 }]);
    expect(store.get('k')).toEqual({ data: [{ id: 1 }], fetchedAt: NOW });
  });

  it('returns a fresh cached copy without fetching', async () => {
    store.set('k', { data: [{ id: 'old' }], fetchedAt: NOW - 60_000 });
    const fetcher = vi.fn();
    expect(await getCachedList('k', fetcher)).toEqual([{ id: 'old' }]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('returns a stale copy at once and refreshes in the background', async () => {
    store.set('k', { data: [{ id: 'old' }], fetchedAt: NOW - 16 * 60_000 });
    const fetcher = vi.fn(async () => [{ id: 'new' }]);
    expect(await getCachedList('k', fetcher)).toEqual([{ id: 'old' }]);
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(store.get('k').data).toEqual([{ id: 'new' }]);
  });

  it('keeps the last good copy when a refresh comes back empty', async () => {
    store.set('k', { data: { tracks: [{ id: 'old' }] }, fetchedAt: NOW - 16 * 60_000 });
    await getCachedList('k', async () => ({ tracks: [] }));
    await flush();
    expect(store.get('k').data).toEqual({ tracks: [{ id: 'old' }] });
  });

  it('shares one fetch between parallel callers', async () => {
    let resolve;
    const fetcher = vi.fn(() => new Promise((r) => (resolve = r)));
    const a = getCachedList('k', fetcher);
    const b = getCachedList('k', fetcher);
    resolve([{ id: 1 }]);
    expect(await a).toEqual([{ id: 1 }]);
    expect(await b).toEqual([{ id: 1 }]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(db.setListCache).toHaveBeenCalledTimes(1);
  });
});

describe('refreshSavedPlaylists', () => {
  it('fetches every saved YouTube/Spotify playlist and skips the rest', async () => {
    db.getPlaylists.mockReturnValue([
      { name: 'yt', spotify_url: 'https://www.youtube.com/playlist?list=PL1' },
      { name: 'album', spotify_url: 'https://open.spotify.com/album/abc' },
      { name: 'odd', spotify_url: 'https://example.com/x' }
    ]);
    getPlaylist.mockResolvedValue([{ url: 'v1' }]);
    getPublicAlbumTracks.mockRejectedValue(new Error('down'));

    expect(await refreshSavedPlaylists()).toBe(1);
    expect(store.get('yt:https://www.youtube.com/playlist?list=PL1:50').data).toEqual([
      { url: 'v1' }
    ]);
    expect(getPublicAlbumTracks).toHaveBeenCalledWith('abc');
  });
});
