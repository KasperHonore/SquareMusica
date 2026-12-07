/**
 * Socket.io event type constants for real-time communication
 */

// Events sent from server to clients
export const ServerEvents = {
  QUEUE_UPDATE: 'queue:update',
  TRACK_CHANGE: 'track:change',
  PLAYER_STATE: 'player:state',
  TRACK_PROGRESS: 'track:progress',
  INITIAL_STATE: 'initial:state',
  RESOLUTION_PROGRESS: 'resolution:progress',
  VOICE_CONTEXT: 'voice:context',
  HISTORY_CLEARED: 'history:cleared',
  PLAYLISTS_UPDATE: 'playlists:update',
  VOICE_CHOOSE: 'voice:choose',
  SESSIONS_UPDATE: 'sessions:update'
};

// Events sent from clients to server
export const ClientEvents = {
  QUEUE_ADD: 'queue:add',
  QUEUE_REMOVE: 'queue:remove',
  QUEUE_REORDER: 'queue:reorder',
  PLAYER_CONTROL: 'player:control',
  VOICE_JOIN: 'voice:join',
  VOICE_LEAVE: 'voice:leave',
  PLAYLIST_CREATE: 'playlist:create',
  PLAYLIST_DELETE: 'playlist:delete',
  PLAYLIST_REORDER: 'playlist:reorder',
  PLAYLIST_RENAME: 'playlist:rename',
  SESSION_RESTORE: 'session:restore'
};
