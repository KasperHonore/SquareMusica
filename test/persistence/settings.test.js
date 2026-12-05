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
