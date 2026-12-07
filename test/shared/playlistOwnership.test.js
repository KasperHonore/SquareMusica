import { describe, it, expect, afterEach } from 'vitest';
import { canDeletePlaylist } from '../../src/shared/playlistOwnership.js';
import { isAdmin } from '../../src/shared/admin.js';

const alice = { username: 'alice', discord_id: '1' };
const bob = { username: 'bob', discord_id: '2' };

afterEach(() => {
  delete process.env.ADMIN_IDS;
});

describe('isAdmin', () => {
  it('matches Discord IDs from ADMIN_IDS', () => {
    process.env.ADMIN_IDS = '5, 2 9';
    expect(isAdmin(bob)).toBe(true);
    expect(isAdmin(alice)).toBe(false);
    expect(isAdmin(null)).toBe(false);
  });

  it('has no admins when unset', () => {
    expect(isAdmin(bob)).toBe(false);
  });
});

describe('canDeletePlaylist', () => {
  it('allows only the creator', () => {
    const playlist = { created_by: 'alice' };
    expect(canDeletePlaylist(playlist, alice)).toBe(true);
    expect(canDeletePlaylist(playlist, bob)).toBe(false);
  });

  it('allows an admin', () => {
    process.env.ADMIN_IDS = '2';
    expect(canDeletePlaylist({ created_by: 'alice' }, bob)).toBe(true);
  });

  it('allows anyone for playlists without a creator', () => {
    expect(canDeletePlaylist({ created_by: null }, bob)).toBe(true);
  });

  it('refuses without playlist or user', () => {
    expect(canDeletePlaylist(null, alice)).toBe(false);
    expect(canDeletePlaylist({ created_by: 'alice' }, null)).toBe(false);
  });
});
