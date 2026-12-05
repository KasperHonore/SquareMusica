import { logger } from '../utils/logger.js';

// Spotify's public embed player (open.spotify.com/embed/...) ships the track list
// as JSON inside the page. Reading it needs no API credentials and is not affected
// by the 2026 Web API restrictions for Development Mode apps. It is an unofficial
// source, so every caller falls back to the Web API when this returns null.
//
// Known limit: Spotify only embeds the first 100 tracks of a playlist.

const EMBED_TIMEOUT_MS = 10_000;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

/**
 * Pull the embed entity out of the page HTML. Spotify has used three script
 * shapes over time; all are tried.
 * @param {string} html
 * @returns {Object|null}
 */
export function parseEmbedHtml(html) {
  if (typeof html !== 'string') return null;

  const script = (id) => {
    const match = html.match(new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`));
    return match ? match[1].trim() : null;
  };

  try {
    const nextData = script('__NEXT_DATA__');
    if (nextData) {
      const entity = JSON.parse(nextData)?.props?.pageProps?.state?.data?.entity;
      if (entity) return entity;
    }

    const initialState = script('initial-state');
    if (initialState) {
      const entity = JSON.parse(Buffer.from(initialState, 'base64').toString('utf8'))?.data?.entity;
      if (entity) return entity;
    }

    const resource = script('resource');
    if (resource) {
      return JSON.parse(Buffer.from(resource, 'base64').toString('utf8')) || null;
    }
  } catch (error) {
    logger.warn('[SpotifyEmbed] Could not parse embed data:', error.message);
  }
  return null;
}

/**
 * Turn one embed track entry into the normalized track shape spotify.js uses.
 * @param {Object} item
 * @returns {Object|null}
 */
export function normalizeEmbedTrack(item) {
  const uri = typeof item?.uri === 'string' ? item.uri : '';
  const id = uri.startsWith('spotify:track:') ? uri.slice('spotify:track:'.length) : null;
  const title = item?.title || item?.name;
  if (!id || !title) return null;

  const artists = Array.isArray(item.artists)
    ? item.artists.map((a) => a?.name).filter(Boolean)
    : typeof item.subtitle === 'string'
      ? item.subtitle.split(/,\s*/).filter(Boolean)
      : [];

  return {
    spotifyId: id,
    title,
    artists,
    durationMs: item.duration || 0,
    spotifyUrl: `https://open.spotify.com/track/${id}`
  };
}

/**
 * Fetch the embed entity for a Spotify playlist, album or track.
 * @param {'playlist'|'album'|'track'} type
 * @param {string} id
 * @returns {Promise<Object|null>} Raw embed entity, or null on any failure
 */
export async function fetchEmbedEntity(type, id) {
  if (!/^[a-zA-Z0-9]+$/.test(id || '')) return null;
  try {
    const response = await fetch(`https://open.spotify.com/embed/${type}/${id}`, {
      headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'en' },
      signal: AbortSignal.timeout(EMBED_TIMEOUT_MS)
    });
    if (!response.ok) {
      logger.warn(`[SpotifyEmbed] ${type} ${id}: HTTP ${response.status}`);
      return null;
    }
    return parseEmbedHtml(await response.text());
  } catch (error) {
    logger.warn(`[SpotifyEmbed] ${type} ${id} failed:`, error.message);
    return null;
  }
}

/**
 * Tracks of a playlist or album from its embed page.
 * @param {'playlist'|'album'} type
 * @param {string} id
 * @returns {Promise<Object[]|null>} Normalized tracks, or null if unavailable
 */
export async function getEmbedTracks(type, id) {
  const entity = await fetchEmbedEntity(type, id);
  if (!Array.isArray(entity?.trackList)) return null;
  return entity.trackList.map(normalizeEmbedTrack).filter(Boolean);
}

/**
 * A single track from its embed page.
 * @param {string} id
 * @returns {Promise<Object|null>}
 */
export async function getEmbedTrack(id) {
  const entity = await fetchEmbedEntity('track', id);
  return entity
    ? normalizeEmbedTrack({ ...entity, uri: entity.uri || `spotify:track:${id}` })
    : null;
}

/**
 * Name, cover and track count of a playlist or album from its embed page.
 * @param {'playlist'|'album'} type
 * @param {string} id
 * @returns {Promise<{ name: string, images: Array, owner: string, totalTracks: number }|null>}
 */
export async function getEmbedInfo(type, id) {
  const entity = await fetchEmbedEntity(type, id);
  if (!entity) return null;
  const images = entity.coverArt?.sources || entity.images || [];
  return {
    name: entity.name || entity.title || 'Unknown',
    images,
    owner: entity.subtitle || 'Unknown',
    artists: typeof entity.subtitle === 'string' ? [entity.subtitle] : [],
    totalTracks: Array.isArray(entity.trackList) ? entity.trackList.length : 0
  };
}
