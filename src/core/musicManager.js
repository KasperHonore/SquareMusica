import { EventEmitter } from 'events';
import { db } from '../persistence/db.js';
import { resolutionManager } from '../services/resolutionManager.js';
import { tryPlayWithFallback } from '../services/trackResolver.js';
import { advanceAndPlay } from '../services/playback.js';
import { addTracksToQueue } from '../shared/queueHelpers.js';
import { getDefaultVolume } from '../shared/volume.js';
import { logger } from '../utils/logger.js';

class MusicManager extends EventEmitter {
  constructor() {
    super();
    this.player = null;
    this.queue = null;
    this.guildId = null;
    // Transport-layer getters injected at startup so core/ never imports from
    // transports/. getConnection is wired by playback.js; the rest by client.js
    // (all mirror playback.js's setGetConnection pattern).
    this.getConnection = null;
    this.getBotInfo = null;
    this.getChannelInfo = null;
    this.isConnected = null;
    this._resolutionListenersSetup = false;
    // Where a restored session's first track should start: { track, position }.
    this.resumePoint = null;
  }

  // Inject dependencies from bot
  setPlayer(player) {
    this.player = player;

    // Restore the volume saved before the last restart, if any.
    const savedVolume = db.getSetting('volume');
    if (player && savedVolume !== null) {
      player.setVolume(savedVolume);
    }

    // Forward player events
    if (player) {
      player.on('trackStart', (track) => this.onTrackChange(track));
      player.on('trackEnd', () => this.emitState());
      player.on('stateChange', () => this.emitState());
    }
  }

  setQueue(queue) {
    this.queue = queue;
    // Also set queue in resolution manager
    resolutionManager.setQueue(queue);
    resolutionManager.start();

    // Forward resolution events to clients (only set up once)
    if (!this._resolutionListenersSetup) {
      this._resolutionListenersSetup = true;
      resolutionManager.on('resolution:progress', (stats) => {
        this.emit('resolution:progress', stats);
      });
      resolutionManager.on('resolution:complete', () => {
        this.emitQueueUpdate();
      });
      resolutionManager.on('resolution:failed', () => {
        this.emitQueueUpdate();
      });
    }
  }

  setGuildId(guildId) {
    this.guildId = guildId;
  }

  setGetConnection(fn) {
    this.getConnection = fn;
  }

  setGetBotInfo(fn) {
    this.getBotInfo = fn;
  }

  setGetChannelInfo(fn) {
    this.getChannelInfo = fn;
  }

  setIsConnected(fn) {
    this.isConnected = fn;
  }

  // Helper to emit queue updates with currentIndex
  emitQueueUpdate() {
    this.emit('queue:update', {
      tracks: this.queue?.getAll() || [],
      currentIndex: this.queue?.currentIndex || 0
    });
  }

  // Queue operations (emit events for Socket.io)
  addToQueue(track) {
    if (!this.queue) return false;
    this.queue.add(track);
    this.emitQueueUpdate();
    return true;
  }

  removeFromQueue(index) {
    if (!this.queue) return false;
    const removed = this.queue.remove(index);
    if (removed) {
      this.emitQueueUpdate();
    }
    return removed;
  }

  reorderQueue(from, to) {
    if (!this.queue) return false;
    const success = this.queue.reorder(from, to);
    if (success) {
      this.emitQueueUpdate();
    }
    return success;
  }

  clearQueue() {
    if (!this.queue) return false;
    this.queue.clear();
    this.emitQueueUpdate();
    return true;
  }

  clearUpcomingQueue() {
    if (!this.queue) return false;
    this.queue.clearUpcoming();
    this.emitQueueUpdate();
    return true;
  }

  shuffleQueue() {
    if (!this.queue) return false;
    this.queue.shuffle();
    this.emitQueueUpdate();
    return true;
  }

  // Playback operations
  play() {
    if (!this.player) return false;
    this.player.resume();
    this.emitState();
    return true;
  }

  pause() {
    if (!this.player) return false;
    this.player.pause();
    this.emitState();
    return true;
  }

  async skip() {
    if (!this.player || !this.queue) return false;

    const connection = this.getConnection?.(this.guildId);
    await advanceAndPlay({ player: this.player, queue: this.queue, connection, skipCurrent: true });
    return true;
  }

  // Add resolved/raw tracks to the queue via the shared helper. Transports call
  // this instead of importing addTracksToQueue + resolutionManager themselves.
  addTracks(rawTracks, userInfo) {
    return addTracksToQueue({
      musicManager: this,
      resolutionManager,
      queue: this.queue,
      currentIndex: this.getCurrentIndex(),
      rawTracks,
      userInfo
    });
  }

  // Start playback if nothing is playing/paused (used after a queue add). Returns
  // whether a track actually started.
  async ensurePlaying() {
    if (!this.player || !this.queue) return false;
    if (this.player.isPlaying() || this.player.isPaused()) return false;

    const connection = this.getConnection?.(this.guildId);
    if (!connection) return false;

    // A restored session continues its first track where it was.
    const resume = this.resumePoint;
    this.resumePoint = null;
    const current = this.queue.getCurrent();
    if (resume && current && resume.track === current && resume.position > 0) {
      const resumed = await this.player.play(current, connection, { startAt: resume.position });
      if (resumed) return true;
    }

    const { played } = await tryPlayWithFallback(this.player, this.queue, connection);
    if (!played && this.queue.length > 0) {
      this.emit('track:change', null);
      this.emitState();
    }
    return played;
  }

  // Go back to the previous track and play it.
  async playPrevious() {
    if (!this.queue || !this.player) return false;

    const prev = this.queue.previous();
    if (prev) {
      const connection = this.getConnection?.(this.guildId);
      if (connection) {
        const success = await this.player.play(prev, connection);
        if (!success) {
          this.emit('track:change', null);
          this.emitState();
        }
      }
    }
    this.emitQueueUpdate();
    return true;
  }

  /**
   * Remember the rest of the queue (current track onward, with the position in
   * the current track) for every user who requested one of those tracks, so
   * each can continue it later. Called before the queue is cleared.
   */
  saveSessions() {
    if (!this.queue || !this.player) return;
    const remaining = this.queue
      .getAll()
      .slice(this.getCurrentIndex(), this.getCurrentIndex() + 1000);
    if (remaining.length === 0) return;

    const active = this.player.isPlaying() || this.player.isPaused();
    const session = {
      tracks: remaining.map((t) => ({ ...t, loopReplay: false, hasPlayed: false })),
      position: active ? this.player.getPosition() : 0
    };
    const userIds = new Set(remaining.map((t) => t.requestedById).filter(Boolean));
    const now = Date.now();
    for (const id of userIds) db.setUserSession(String(id), session, now);
    if (userIds.size > 0) this.emit('sessions:update');
  }

  /** Summary of a user's saved session for the UI, or null. */
  getSessionSummary(discordId) {
    const session = discordId ? db.getUserSession(String(discordId)) : null;
    if (!session?.tracks?.length) return null;
    return {
      title: session.tracks[0].title,
      artist:
        session.tracks[0].channel || session.tracks[0].spotifyData?.artists?.join(', ') || null,
      count: session.tracks.length,
      position: session.position || 0,
      savedAt: session.savedAt
    };
  }

  /**
   * Put a user's saved session back into the queue and play it. replace: clear
   * the current queue first; otherwise it is added after the current tracks.
   * @returns {Promise<boolean>} false when there is nothing to continue
   */
  async restoreSession(discordId, userInfo, { replace = true } = {}) {
    const session = discordId ? db.getUserSession(String(discordId)) : null;
    if (!session?.tracks?.length || !this.queue) return false;
    db.deleteUserSession(String(discordId));

    if (replace) this.stop();
    const wasEmpty = this.queue.length === 0;
    this.addTracks(session.tracks, userInfo);
    // Continue the first track where it was, if it is the one that plays next.
    if (wasEmpty && session.position > 0) {
      this.resumePoint = { track: this.queue.getCurrent(), position: session.position };
    }
    this.emit('sessions:update');
    await this.ensurePlaying();
    return true;
  }

  stop() {
    if (!this.player) return false;
    this.saveSessions();
    this.resumePoint = null;
    this.player.stop();
    if (this.queue) {
      this.queue.clear(); // clear() already resets currentIndex to 0
    }
    this.emit('queue:update', { tracks: [], currentIndex: 0 });
    this.emit('track:change', null);
    this.emitState();
    return true;
  }

  async seek(seconds) {
    if (!this.player) return false;
    const connection = this.getConnection?.(this.guildId);
    const success = await this.player.seek(seconds, connection);
    this.emitState();
    return success;
  }

  setVolume(value) {
    if (!this.player) return false;
    const success = this.player.setVolume(value);
    if (success) {
      db.setSetting('volume', this.player.volume);
      this.emitState();
    }
    return success;
  }

  setLoop(mode) {
    if (!this.queue) return false;
    this.queue.loopMode = mode;
    this.emitState();
    return true;
  }

  // State getters
  getQueue() {
    return this.queue?.getAll() || [];
  }

  getCurrentTrack() {
    return this.queue?.getCurrent() || null;
  }

  getCurrentIndex() {
    return this.queue?.currentIndex || 0;
  }

  getPlayerState() {
    const guildId = this.guildId || process.env.GUILD_ID;
    const connected = this.isConnected?.(guildId) || false;
    logger.debug(`[MusicManager] getPlayerState() guildId=${guildId}, connected=${connected}`);
    return {
      playing: this.player?.isPlaying() || false,
      paused: this.player?.isPaused() || false,
      loop: this.queue?.loopMode || 'off',
      volume: this.player?.volume ?? getDefaultVolume(),
      position: this.player?.getPosition() || 0,
      connected
    };
  }

  emitState() {
    const state = this.getPlayerState();
    logger.debug(`[MusicManager] emitState() connected=${state.connected}`);
    this.emit('player:state', state);
  }

  // Called when track changes
  onTrackChange(track) {
    if (track) {
      // track is the queue entry itself, so the flag Queue.next() set is here.
      // Read once and cleared, so a later non-loop start of the same entry (e.g.
      // after loop is switched off) is counted.
      const loopReplay = track.loopReplay === true;
      db.addToHistory(track, this.guildId, { loopReplay });
      track.loopReplay = false;
      track.hasPlayed = true;
    }
    this.emit('track:change', track);
    this.emitQueueUpdate();
  }

  // Get voice context
  getVoiceContext() {
    const guildId = this.guildId || process.env.GUILD_ID;
    return this.getChannelInfo?.(guildId) || null;
  }

  // Emit voice context update
  emitVoiceContext() {
    const ctx = this.getVoiceContext();
    logger.debug(`[MusicManager] emitVoiceContext()`, ctx ? `channel=${ctx.channelName}` : 'null');
    this.emit('voice:context', ctx);
  }

  // Get full state for initial sync
  getFullState() {
    return {
      queue: this.getQueue(),
      currentIndex: this.getCurrentIndex(),
      currentTrack: this.getCurrentTrack(),
      playerState: this.getPlayerState(),
      resolutionStats: this.queue?.getResolutionStats() || null,
      voiceContext: this.getVoiceContext(),
      botInfo: this.getBotInfo?.() || null
    };
  }
}

// Singleton
export const musicManager = new MusicManager();
