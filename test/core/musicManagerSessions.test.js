import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'events';

const sessions = new Map();
vi.mock('../../src/persistence/db.js', () => ({
  db: {
    getSetting: vi.fn(() => null),
    setSetting: vi.fn(),
    addToHistory: vi.fn(),
    getUserSession: vi.fn((id) => (sessions.has(id) ? { ...sessions.get(id), savedAt: 1 } : null)),
    setUserSession: vi.fn((id, data) => sessions.set(id, JSON.parse(JSON.stringify(data)))),
    deleteUserSession: vi.fn((id) => sessions.delete(id))
  }
}));
vi.mock('../../src/services/resolutionManager.js', () => ({
  resolutionManager: { setQueue: vi.fn(), start: vi.fn(), on: vi.fn() }
}));
vi.mock('../../src/services/trackResolver.js', () => ({
  tryPlayWithFallback: vi.fn(async () => ({ played: true, track: null }))
}));
vi.mock('../../src/services/playback.js', () => ({ advanceAndPlay: vi.fn() }));
vi.mock('../../src/shared/queueHelpers.js', () => ({
  addTracksToQueue: vi.fn(({ queue, rawTracks }) => {
    const tracks = rawTracks.map((t) => ({ ...t }));
    queue.tracks.push(...tracks);
    return { tracks, lazyResolution: false };
  })
}));
vi.mock('../../src/utils/logger.js', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }
}));

import { musicManager } from '../../src/core/musicManager.js';
import { tryPlayWithFallback } from '../../src/services/trackResolver.js';

class FakePlayer extends EventEmitter {
  constructor() {
    super();
    this.playing = false;
    this.position = 0;
    this.play = vi.fn(async () => {
      this.playing = true;
      return true;
    });
    this.stop = vi.fn(() => {
      this.playing = false;
    });
  }
  setVolume() {}
  isPlaying() {
    return this.playing;
  }
  isPaused() {
    return false;
  }
  getPosition() {
    return this.position;
  }
}

function makeQueue(tracks, currentIndex = 0) {
  const queue = {
    tracks,
    currentIndex,
    get length() {
      return queue.tracks.length;
    },
    getCurrent: () => queue.tracks[queue.currentIndex] || null,
    getAll: () => queue.tracks,
    clear: vi.fn(() => {
      queue.tracks = [];
      queue.currentIndex = 0;
    })
  };
  return queue;
}

const a = { title: 'A', url: 'a', duration: 200, requestedById: 'u1' };
const b = { title: 'B', url: 'b', duration: 200, requestedById: 'u2' };
const c = { title: 'C', url: 'c', duration: 200, requestedById: 'u1' };
let player;
let queue;

beforeEach(() => {
  vi.clearAllMocks();
  sessions.clear();
  player = new FakePlayer();
  queue = makeQueue([a, b, c], 1);
  musicManager.setPlayer(player);
  musicManager.setQueue(queue);
  musicManager.setGetConnection(() => ({}));
  musicManager.resumePoint = null;
});

describe('per-user sessions', () => {
  it('saves the rest of the queue for every requester when the queue is cleared', () => {
    player.playing = true;
    player.position = 42;

    musicManager.stop();

    expect(queue.clear).toHaveBeenCalled();
    for (const id of ['u1', 'u2']) {
      expect(sessions.get(id).tracks.map((t) => t.title)).toEqual(['B', 'C']);
      expect(sessions.get(id).position).toBe(42);
    }
    expect(musicManager.getSessionSummary('u2')).toMatchObject({ title: 'B', count: 2 });
  });

  it('restores a session and continues the first track at its position', async () => {
    player.playing = true;
    player.position = 42;
    musicManager.stop();
    player.playing = false;

    const user = { username: 'one', id: 'u1', avatar: null };
    expect(await musicManager.restoreSession('u1', user)).toBe(true);

    expect(queue.tracks.map((t) => t.title)).toEqual(['B', 'C']);
    expect(player.play).toHaveBeenCalledWith(queue.tracks[0], {}, { startAt: 42 });
    expect(sessions.has('u1')).toBe(false);
    expect(sessions.has('u2')).toBe(true);
  });

  it('adds after the current queue without a start position', async () => {
    sessions.set('u1', { tracks: [{ title: 'X', url: 'x', duration: 100 }], position: 30 });
    player.playing = true;

    await musicManager.restoreSession('u1', { id: 'u1' }, { replace: false });

    expect(queue.clear).not.toHaveBeenCalled();
    expect(queue.tracks.map((t) => t.title)).toEqual(['A', 'B', 'C', 'X']);
    expect(musicManager.resumePoint).toBeNull();
    expect(tryPlayWithFallback).not.toHaveBeenCalled();
  });

  it('returns false when there is nothing to continue', async () => {
    expect(await musicManager.restoreSession('nobody', { id: 'nobody' })).toBe(false);
    expect(musicManager.getSessionSummary('nobody')).toBeNull();
  });
});
