import { describe, it, expect, afterEach } from 'vitest';
import { DatabaseManager } from '../../src/persistence/db.js';

let manager;

afterEach(() => {
  manager?.close();
});

describe('settings', () => {
  it('returns null for an unknown key', () => {
    manager = new DatabaseManager(':memory:');
    expect(manager.getSetting('volume')).toBeNull();
  });

  it('stores and overwrites a value', () => {
    manager = new DatabaseManager(':memory:');
    expect(manager.setSetting('volume', 40)).toBe(true);
    expect(manager.getSetting('volume')).toBe('40');
    manager.setSetting('volume', 75);
    expect(manager.getSetting('volume')).toBe('75');
  });
});

describe('list cache', () => {
  it('stores and overwrites track lists', () => {
    manager = new DatabaseManager(':memory:');
    expect(manager.getListCache('k')).toBeNull();
    manager.setListCache('k', [{ id: 1 }], 100);
    expect(manager.getListCache('k')).toEqual({ data: [{ id: 1 }], fetchedAt: 100 });
    manager.setListCache('k', { tracks: [] }, 200);
    expect(manager.getListCache('k')).toEqual({ data: { tracks: [] }, fetchedAt: 200 });
  });
});

describe('playlist order', () => {
  it('lists new playlists first, then the admin order', () => {
    manager = new DatabaseManager(':memory:');
    manager.createPlaylist('a', 'A', 'u', null, 'x');
    manager.createPlaylist('b', 'B', 'u', null, 'x');
    manager.createPlaylist('c', 'C', 'u', null, 'x');
    expect(manager.reorderPlaylists(['c', 'a'])).toBe(true);
    expect(manager.getPlaylists().map((p) => p.id)).toEqual(['b', 'c', 'a']);
    manager.reorderPlaylists(['a', 'b', 'c']);
    expect(manager.getPlaylists().map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('playlist rename', () => {
  it('renames an existing playlist only', () => {
    manager = new DatabaseManager(':memory:');
    manager.createPlaylist('a', 'Old', 'u', null, 'x');
    expect(manager.renamePlaylist('a', 'New')).toBe(true);
    expect(manager.getPlaylistById('a').name).toBe('New');
    expect(manager.renamePlaylist('missing', 'X')).toBe(false);
  });
});

describe('user sessions', () => {
  it('stores, overwrites and deletes a session per user', () => {
    manager = new DatabaseManager(':memory:');
    expect(manager.getUserSession('u1')).toBeNull();
    manager.setUserSession('u1', { tracks: [{ title: 'A' }], position: 5 }, 100);
    expect(manager.getUserSession('u1')).toEqual({
      tracks: [{ title: 'A' }],
      position: 5,
      savedAt: 100
    });
    manager.deleteUserSession('u1');
    expect(manager.getUserSession('u1')).toBeNull();
  });
});
