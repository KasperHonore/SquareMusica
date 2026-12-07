import { describe, it, expect, afterEach } from 'vitest';
import { parseVolume, getDefaultVolume } from '../../src/shared/volume.js';

describe('parseVolume', () => {
  it('accepts numbers and numeric strings, rounded', () => {
    expect(parseVolume(40)).toBe(40);
    expect(parseVolume('55')).toBe(55);
    expect(parseVolume(33.6)).toBe(34);
  });

  it('clamps to 0-100', () => {
    expect(parseVolume(-5)).toBe(0);
    expect(parseVolume(250)).toBe(100);
  });

  it('returns null for non-numeric input', () => {
    expect(parseVolume('loud')).toBeNull();
    expect(parseVolume('')).toBeNull();
    expect(parseVolume(undefined)).toBeNull();
    expect(parseVolume(null)).toBeNull();
    expect(parseVolume(NaN)).toBeNull();
  });
});

describe('getDefaultVolume', () => {
  afterEach(() => {
    delete process.env.DEFAULT_VOLUME;
  });

  it('defaults to full volume when unset or invalid', () => {
    expect(getDefaultVolume()).toBe(100);
    process.env.DEFAULT_VOLUME = 'abc';
    expect(getDefaultVolume()).toBe(100);
  });

  it('reads DEFAULT_VOLUME', () => {
    process.env.DEFAULT_VOLUME = '60';
    expect(getDefaultVolume()).toBe(60);
  });
});
