import { describe, it, expect } from 'vitest';
import { normalizePlaylistUrl } from '../../src/integrations/youtube.js';

describe('normalizePlaylistUrl', () => {
  it('turns any YouTube link with a list id into the playlist URL', () => {
    const expected = 'https://www.youtube.com/playlist?list=PLabc_-1';
    expect(normalizePlaylistUrl('https://www.youtube.com/playlist?list=PLabc_-1')).toBe(expected);
    expect(normalizePlaylistUrl('https://www.youtube.com/watch?v=xyz&list=PLabc_-1')).toBe(
      expected
    );
    expect(normalizePlaylistUrl('https://music.youtube.com/playlist?list=PLabc_-1')).toBe(expected);
  });

  it('returns null for non-playlist and non-YouTube URLs', () => {
    expect(normalizePlaylistUrl('https://www.youtube.com/watch?v=xyz')).toBeNull();
    expect(normalizePlaylistUrl('https://open.spotify.com/playlist/abc')).toBeNull();
    expect(normalizePlaylistUrl('https://www.youtube.com/playlist?list=<script>')).toBeNull();
    expect(normalizePlaylistUrl('not a url')).toBeNull();
  });
});
