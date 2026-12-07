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
