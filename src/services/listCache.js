import { db } from '../persistence/db.js';
import { getRuntimeSetting } from '../shared/runtimeSettings.js';
import { logger } from '../utils/logger.js';
import { getPlaylist, normalizePlaylistUrl, withStableThumbnail } from '../integrations/youtube.js';
import {
  parseSpotifyUrl,
  getPublicPlaylistTracks,
  getPublicAlbumTracks
} from '../integrations/spotify.js';

// key -> in-flight fetch, so parallel requests for one list share one fetch.
const inFlight = new Map();

function isEmpty(data) {
  const tracks = Array.isArray(data) ? data : data?.tracks;
  return !Array.isArray(tracks) || tracks.length === 0;
}

function refresh(key, fetcher) {
  if (inFlight.has(key)) return inFlight.get(key);
  const promise = (async () => {
    try {
      const data = await fetcher();
      // An empty result is usually a failed fetch; keep the last good copy.
      if (!isEmpty(data)) db.setListCache(key, data, Date.now());
      return data;
    } finally {
      inFlight.delete(key);
    }
  })();
  inFlight.set(key, promise);
  return promise;
}

/**
 * Stale-while-revalidate cache for playlist track lists (persisted in SQLite).
 * A cached copy is returned at once; when it is older than the
 * playlistCacheMinutes setting, a fresh copy is fetched in the background for
 * next time. Without a cached copy the caller waits for the fetch.
 *
 * @template T
 * @param {string} key
 * @param {() => Promise<T>} fetcher
 * @returns {Promise<T>}
 */
export async function getCachedList(key, fetcher) {
  const cached = db.getListCache(key);
  if (!cached) return refresh(key, fetcher);

  const maxAgeMs = getRuntimeSetting('playlistCacheMinutes') * 60_000;
  if (Date.now() - cached.fetchedAt >= maxAgeMs) {
    refresh(key, fetcher).catch((err) =>
      logger.warn(`[ListCache] Background refresh failed for ${key}:`, err.message)
    );
  }
  return cached.data;
}

function youTubeSource(url) {
  const limit = getRuntimeSetting('youtubePlaylistLimit');
  const id = normalizePlaylistUrl(url) || url;
  return { key: `yt:${id}:${limit}`, fetcher: () => getPlaylist(url, limit) };
}

function spotifySource(type, id) {
  const fetch = type === 'album' ? getPublicAlbumTracks : getPublicPlaylistTracks;
  return { key: `sp:${type}:${id}`, fetcher: () => fetch(id) };
}

/** YouTube playlist videos (cached per playlist and current limit). */
export async function getYouTubePlaylistCached(url) {
  const { key, fetcher } = youTubeSource(url);
  // Also fixes thumbnails in lists cached before stable links were used.
  return (await getCachedList(key, fetcher)).map(withStableThumbnail);
}

/** Spotify playlist tracks ({ tracks, total, truncated }). */
export function getSpotifyPlaylistCached(id) {
  const { key, fetcher } = spotifySource('playlist', id);
  return getCachedList(key, fetcher);
}

/** Spotify album tracks ({ tracks, total, truncated }). */
export function getSpotifyAlbumCached(id) {
  const { key, fetcher } = spotifySource('album', id);
  return getCachedList(key, fetcher);
}

/**
 * Cache source for a saved playlist URL (YouTube playlist, Spotify playlist or
 * album), or null when it is none of these.
 * @param {string} url
 */
export function sourceForSavedUrl(url) {
  if (normalizePlaylistUrl(url)) return youTubeSource(url);
  const { type, id } = parseSpotifyUrl(url);
  if ((type === 'playlist' || type === 'album') && id) return spotifySource(type, id);
  return null;
}

/**
 * Fetch every saved playlist again, one after another, and update the cache.
 * Failures are logged and skipped.
 * @returns {Promise<number>} how many playlists were refreshed
 */
export async function refreshSavedPlaylists() {
  let refreshed = 0;
  for (const playlist of db.getPlaylists()) {
    const source = sourceForSavedUrl(playlist.spotify_url);
    if (!source) continue;
    try {
      await refresh(source.key, source.fetcher);
      refreshed++;
    } catch (err) {
      logger.warn(`[ListCache] Refresh failed for "${playlist.name}":`, err.message);
    }
  }
  return refreshed;
}

let refreshTimer = null;

/**
 * Refresh all saved playlists every playlistRefreshMinutes (0 = off). The
 * interval is read again after each run, so changes in the admin settings
 * apply without a restart.
 */
export function startPlaylistRefresh() {
  stopPlaylistRefresh();
  const schedule = () => {
    const minutes = getRuntimeSetting('playlistRefreshMinutes');
    // When off, look again in 5 minutes in case it gets turned on.
    const delayMs = (minutes > 0 ? minutes : 5) * 60_000;
    refreshTimer = setTimeout(async () => {
      if (getRuntimeSetting('playlistRefreshMinutes') > 0) {
        const count = await refreshSavedPlaylists().catch(() => 0);
        logger.debug(`[ListCache] Refreshed ${count} saved playlists`);
      }
      schedule();
    }, delayMs);
    refreshTimer.unref?.();
  };
  schedule();
}

export function stopPlaylistRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
}
