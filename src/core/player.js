import {
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  NoSubscriberBehavior
} from '@discordjs/voice';
import { EventEmitter } from 'events';
import { getStream, seekStream } from '../integrations/youtube.js';
import { resolutionManager, ResolutionManager } from '../services/resolutionManager.js';
import { parseVolume, getDefaultVolume, MAX_VOLUME } from '../shared/volume.js';
import { logger } from '../utils/logger.js';

class MusicPlayer extends EventEmitter {
  constructor() {
    super();
    this.audioPlayer = createAudioPlayer({
      behaviors: {
        noSubscriber: NoSubscriberBehavior.Pause
      }
    });
    this.currentTrack = null;
    this.startTime = null;
    this.pausedAt = null;
    this._currentCleanup = null;
    this._switching = false;
    this._resource = null;
    // Resources ended on purpose (skip/stop/track switch). Their stream errors
    // are expected and must not be reported as failures.
    this._abandonedResources = new WeakSet();
    this.volume = getDefaultVolume();

    this._setupListeners();
  }

  _setupListeners() {
    // Debug: log all AudioPlayer state transitions
    this.audioPlayer.on('stateChange', (oldState, newState) => {
      logger.info(
        `[Player] State: ${oldState.status} -> ${newState.status}`,
        `resource=${!!newState.resource}`,
        `missedFrames=${newState.missedFrames ?? 'n/a'}`
      );
    });

    this.audioPlayer.on(AudioPlayerStatus.Idle, () => {
      this._cleanupCurrentStream();
      if (this._switching) return;
      if (this.currentTrack) {
        this.emit('trackEnd', this.currentTrack);
        this.currentTrack = null;
        this.startTime = null;
      }
    });

    this.audioPlayer.on(AudioPlayerStatus.Playing, () => {
      this.emit('stateChange', 'playing');
    });

    this.audioPlayer.on(AudioPlayerStatus.Paused, () => {
      this.emit('stateChange', 'paused');
    });

    this.audioPlayer.on('error', (error) => {
      if (error.resource && this._abandonedResources.has(error.resource)) {
        logger.debug('[Player] Stream of a stopped track closed:', error.message);
        return;
      }
      logger.error('Audio player error:', error);
      this._cleanupCurrentStream();
      if (this._switching) return;
      this.emit('error', error);
    });
  }

  _cleanupCurrentStream() {
    this._resource = null;
    if (this._currentCleanup) {
      try {
        this._currentCleanup();
      } catch (err) {
        logger.error('[Player] Error during stream cleanup:', err);
      }
      this._currentCleanup = null;
    }
  }

  /**
   * Play a track
   * @param {Object} track - Track object with url (or unresolved Spotify track)
   * @param {Object} connection - Voice connection
   * @param {{ startAt?: number }} [options] - Start this many seconds into the track
   * @returns {Promise<boolean>} True if playback started, false if track failed
   */
  async play(track, connection, { startAt = 0 } = {}) {
    try {
      logger.info('Player.play() called with track:', track?.title);

      // Stop player and clean up previous stream before switching tracks
      this._switching = true;
      this._abandonCurrentResource();
      this.audioPlayer.stop();
      this._cleanupCurrentStream();

      // Check if track needs resolution
      if (!track.url || ResolutionManager.needsResolution(track)) {
        logger.info('Track needs resolution, resolving on-demand:', track.title);
        const resolved = await resolutionManager.ensureResolved(track);

        if (!resolved) {
          logger.warn('Failed to resolve track, skipping:', track.title);
          this.emit('trackFailed', track);
          return false;
        }

        // Track object is mutated by ensureResolved
        track = resolved;
      }

      logger.info('Playing track URL:', track.url);
      // Resume part-way only when the track is long enough (not live).
      const offset =
        startAt > 0 && track.duration && startAt < track.duration - 1 ? Math.floor(startAt) : 0;
      const streamResult =
        offset > 0 ? seekStream(await getStream(track.url), offset) : await getStream(track.url);
      this._currentCleanup = streamResult.cleanup || null;

      const resource = createAudioResource(streamResult.stream, {
        inputType: streamResult.type,
        inlineVolume: true
      });
      this._resource = resource;
      this._applyVolume();

      this.currentTrack = track;
      this.startTime = Date.now() - offset * 1000;
      this.pausedAt = null;

      connection.subscribe(this.audioPlayer);
      this.audioPlayer.play(resource);
      this._switching = false;

      this.emit('trackStart', track);
      return true;
    } catch (error) {
      logger.error('Play error:', error);
      this._switching = false;
      this._cleanupCurrentStream();
      this.emit('error', error);
      throw error;
    }
  }

  /**
   * Jump to a position in the current track by restarting its stream there.
   * Playback continues (a paused track resumes) from the new position.
   * @param {number} seconds - Target position in seconds
   * @param {Object} connection - Voice connection
   * @returns {Promise<boolean>} False if there is nothing seekable to seek in
   */
  async seek(seconds, connection) {
    const track = this.currentTrack;
    const target = Math.floor(Number(seconds));
    // Live streams (duration 0) cannot be skipped into.
    if (!track?.url || !connection || !track.duration) return false;
    if (!Number.isFinite(target) || target < 0 || target >= track.duration) return false;

    this._switching = true;
    this._abandonCurrentResource();
    this.audioPlayer.stop();
    this._cleanupCurrentStream();

    try {
      const streamResult =
        target > 0 ? seekStream(await getStream(track.url), target) : await getStream(track.url);
      this._currentCleanup = streamResult.cleanup || null;

      const resource = createAudioResource(streamResult.stream, {
        inputType: streamResult.type,
        inlineVolume: true
      });
      this._resource = resource;
      this._applyVolume();

      this.startTime = Date.now() - target * 1000;
      this.pausedAt = null;

      connection.subscribe(this.audioPlayer);
      this.audioPlayer.play(resource);
      this._switching = false;
      return true;
    } catch (error) {
      logger.error('Seek error:', error);
      this._switching = false;
      this._cleanupCurrentStream();
      // The old stream is gone; treat it like a finished track so the queue moves on.
      if (this.currentTrack) {
        this.emit('trackEnd', this.currentTrack);
        this.currentTrack = null;
        this.startTime = null;
      }
      return false;
    }
  }

  /**
   * Mark the active resource as deliberately ended.
   */
  _abandonCurrentResource() {
    const resource = this.audioPlayer.state.resource;
    if (resource) this._abandonedResources.add(resource);
  }

  /**
   * Apply the current volume to the playing resource, if any.
   */
  _applyVolume() {
    // Logarithmic so equal slider steps sound like equal loudness steps.
    this._resource?.volume?.setVolumeLogarithmic(this.volume / MAX_VOLUME);
  }

  /**
   * Set playback volume. Applies immediately and to every later track.
   * @param {number|string} value - Volume in percent (0-100)
   * @returns {boolean} False if the value is not numeric
   */
  setVolume(value) {
    const volume = parseVolume(value);
    if (volume === null) return false;
    this.volume = volume;
    this._applyVolume();
    return true;
  }

  /**
   * Pause playback
   */
  pause() {
    if (this.audioPlayer.state.status === AudioPlayerStatus.Playing) {
      this.pausedAt = Date.now();
      this.audioPlayer.pause();
      return true;
    }
    return false;
  }

  /**
   * Resume playback
   */
  resume() {
    if (this.audioPlayer.state.status === AudioPlayerStatus.Paused) {
      if (this.pausedAt && this.startTime) {
        // Adjust start time to account for pause duration
        this.startTime += Date.now() - this.pausedAt;
      }
      this.pausedAt = null;
      this.audioPlayer.unpause();
      return true;
    }
    return false;
  }

  /**
   * Stop playback
   */
  stop() {
    this._switching = true;
    this._abandonCurrentResource();
    this.audioPlayer.stop();
    this._cleanupCurrentStream();
    this._switching = false;
    this.currentTrack = null;
    this.startTime = null;
    this.pausedAt = null;
  }

  /**
   * Get current playback position in seconds
   * @returns {number}
   */
  getPosition() {
    if (!this.startTime) return 0;

    if (this.pausedAt) {
      return Math.floor((this.pausedAt - this.startTime) / 1000);
    }

    return Math.floor((Date.now() - this.startTime) / 1000);
  }

  /**
   * Check if currently playing
   * @returns {boolean}
   */
  isPlaying() {
    return this.audioPlayer.state.status === AudioPlayerStatus.Playing;
  }

  /**
   * Check if paused
   * @returns {boolean}
   */
  isPaused() {
    return this.audioPlayer.state.status === AudioPlayerStatus.Paused;
  }
}

export { MusicPlayer };
