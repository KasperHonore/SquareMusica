import { describe, it, expect, afterEach } from 'vitest';
import {
  getRuntimeSetting,
  setRuntimeOverride,
  clearRuntimeOverrides,
  describeRuntimeSettings
} from '../../src/shared/runtimeSettings.js';

afterEach(() => {
  clearRuntimeOverrides();
  delete process.env.YOUTUBE_PLAYLIST_LIMIT;
  delete process.env.YT_DLP_AUTO_UPDATE;
});

describe('runtimeSettings', () => {
  it('falls back to the default', () => {
    expect(getRuntimeSetting('youtubePlaylistLimit')).toBe(50);
    expect(getRuntimeSetting('ytDlpAutoUpdate')).toBe(true);
  });

  it('reads the env var and ignores invalid values', () => {
    process.env.YOUTUBE_PLAYLIST_LIMIT = '200';
    expect(getRuntimeSetting('youtubePlaylistLimit')).toBe(200);
    process.env.YOUTUBE_PLAYLIST_LIMIT = 'abc';
    expect(getRuntimeSetting('youtubePlaylistLimit')).toBe(50);
    process.env.YT_DLP_AUTO_UPDATE = 'false';
    expect(getRuntimeSetting('ytDlpAutoUpdate')).toBe(false);
  });

  it('lets an override win over env until reset', () => {
    process.env.YOUTUBE_PLAYLIST_LIMIT = '200';
    expect(setRuntimeOverride('youtubePlaylistLimit', 300)).toBe(300);
    expect(getRuntimeSetting('youtubePlaylistLimit')).toBe(300);
    expect(setRuntimeOverride('youtubePlaylistLimit', null)).toBe(200);
  });

  it('rejects unknown keys and invalid values', () => {
    expect(() => setRuntimeOverride('nope', 1)).toThrow();
    expect(() => setRuntimeOverride('youtubePlaylistLimit', 0)).toThrow();
    expect(() => setRuntimeOverride('logLevel', 'loud')).toThrow();
  });

  it('describes every setting with its source', () => {
    setRuntimeOverride('logLevel', 'debug');
    const log = describeRuntimeSettings().find((s) => s.key === 'logLevel');
    expect(log).toMatchObject({ value: 'debug', overridden: true, values: expect.any(Array) });
  });
});
