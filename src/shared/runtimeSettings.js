/**
 * Settings an admin can change at runtime from the web UI. Each one starts from
 * its environment variable (or the built-in default) and can be overridden; an
 * override wins until it is reset. This module only holds values in memory;
 * services/settings.js loads and saves the overrides.
 */
export const SETTING_DEFINITIONS = {
  youtubePlaylistLimit: {
    env: 'YOUTUBE_PLAYLIST_LIMIT',
    type: 'int',
    min: 1,
    max: 5000,
    default: 50,
    label: 'YouTube playlist limit',
    description: 'Max videos imported from one YouTube playlist.'
  },
  ytDlpAutoUpdate: {
    env: 'YT_DLP_AUTO_UPDATE',
    type: 'bool',
    default: true,
    label: 'yt-dlp auto-update',
    description: 'Update yt-dlp at startup and once a day.'
  },
  ytDlpMaxConcurrency: {
    env: 'YT_DLP_MAX_CONCURRENCY',
    type: 'int',
    min: 1,
    max: 32,
    default: 4,
    label: 'yt-dlp parallel lookups',
    description: 'Max yt-dlp search/info/playlist processes at once.'
  },
  ytDlpMaxQueue: {
    env: 'YT_DLP_MAX_QUEUE',
    type: 'int',
    min: 1,
    max: 1000,
    default: 50,
    label: 'yt-dlp waiting lookups',
    description: 'Lookups allowed to wait for a free slot before new ones are rejected.'
  },
  ytDlpStreamTimeoutMs: {
    env: 'YT_DLP_STREAM_TIMEOUT_MS',
    type: 'int',
    min: 1000,
    max: 120000,
    default: 15000,
    label: 'Stream start timeout (ms)',
    description: 'Give up on a track whose stream sends no audio within this time.'
  },
  playlistCacheMinutes: {
    env: 'PLAYLIST_CACHE_MINUTES',
    type: 'int',
    min: 0,
    max: 10080,
    default: 15,
    label: 'Playlist cache (minutes)',
    description:
      'Saved track lists show at once; older than this, they are refreshed in the background.'
  },
  playlistRefreshMinutes: {
    env: 'PLAYLIST_REFRESH_MINUTES',
    type: 'int',
    min: 0,
    max: 10080,
    default: 60,
    label: 'Playlist auto-refresh (minutes)',
    description: 'Fetch all saved playlists again in the background this often. 0 = off.'
  },
  logLevel: {
    env: 'LOG_LEVEL',
    type: 'enum',
    values: ['error', 'warn', 'info', 'debug'],
    default: 'info',
    label: 'Log level',
    description: 'How much the bot writes to the container log.'
  }
};

const overrides = new Map();

/**
 * Parse a raw value for a setting. Returns null when it is missing or invalid.
 * @param {object} def
 * @param {unknown} raw
 */
export function parseSettingValue(def, raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  const text = String(raw).trim().toLowerCase();
  switch (def.type) {
    case 'int': {
      const n = Number(text);
      if (!Number.isInteger(n) || n < def.min || n > def.max) return null;
      return n;
    }
    case 'bool':
      if (text === 'true' || text === '1') return true;
      if (text === 'false' || text === '0') return false;
      return null;
    case 'enum':
      return def.values.includes(text) ? text : null;
    default:
      return null;
  }
}

function envValue(def) {
  return parseSettingValue(def, process.env[def.env]);
}

/**
 * Current value of a setting: override, else env var, else default.
 * @param {keyof typeof SETTING_DEFINITIONS} key
 */
export function getRuntimeSetting(key) {
  const def = SETTING_DEFINITIONS[key];
  if (overrides.has(key)) return overrides.get(key);
  return envValue(def) ?? def.default;
}

/**
 * Set (value) or clear (null) the override for a setting. Throws on an unknown
 * key or an invalid value.
 * @returns {unknown} the new effective value
 */
export function setRuntimeOverride(key, raw) {
  const def = SETTING_DEFINITIONS[key];
  if (!def) throw new Error(`Unknown setting: ${key}`);
  if (raw === null) {
    overrides.delete(key);
  } else {
    const value = parseSettingValue(def, raw);
    if (value === null) throw new Error(`Invalid value for ${def.label}`);
    overrides.set(key, value);
  }
  return getRuntimeSetting(key);
}

/** All settings with their metadata, for the admin UI. */
export function describeRuntimeSettings() {
  return Object.entries(SETTING_DEFINITIONS).map(([key, def]) => ({
    key,
    label: def.label,
    description: def.description,
    type: def.type,
    min: def.min,
    max: def.max,
    values: def.values,
    env: def.env,
    value: getRuntimeSetting(key),
    envValue: envValue(def),
    defaultValue: def.default,
    overridden: overrides.has(key)
  }));
}

/** Test helper: drop all overrides. */
export function clearRuntimeOverrides() {
  overrides.clear();
}
