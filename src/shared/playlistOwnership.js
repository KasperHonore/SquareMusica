import { isAdmin } from './admin.js';

/**
 * Whether a user may delete a saved playlist: its creator or an admin.
 * Playlists saved before the creator was recorded stay deletable by anyone.
 * @param {{ created_by?: string|null }|null|undefined} playlist
 * @param {{ username?: string, discord_id?: string }|null|undefined} user
 * @returns {boolean}
 */
export function canDeletePlaylist(playlist, user) {
  if (!playlist || !user) return false;
  if (isAdmin(user)) return true;
  return !playlist.created_by || playlist.created_by === user.username;
}

/**
 * Valid payload for a playlist reorder: a non-empty list of unique string ids.
 * @param {unknown} ids
 * @returns {boolean}
 */
export function isIdList(ids) {
  return (
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.length <= 1000 &&
    ids.every((id) => typeof id === 'string' && id.length > 0) &&
    new Set(ids).size === ids.length
  );
}

export const MAX_PLAYLIST_NAME_LENGTH = 100;

/**
 * Trimmed playlist name, or null when empty or too long.
 * @param {unknown} name
 * @returns {string|null}
 */
export function parsePlaylistName(name) {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_PLAYLIST_NAME_LENGTH ? trimmed : null;
}
