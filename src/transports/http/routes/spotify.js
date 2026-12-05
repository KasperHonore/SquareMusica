import { Router } from 'express';
import {
  parseSpotifyUrl,
  getPublicAlbum,
  getPublicPlaylist
} from '../../../integrations/spotify.js';
import { normalizePlaylistUrl, getPlaylistInfo } from '../../../integrations/youtube.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

/**
 * GET /api/spotify/info?url=... - Get Spotify album/playlist metadata
 * Returns: { type, name, images, trackCount }
 */
router.get('/info', authMiddleware, async (req, res) => {
  const { url } = req.query;

  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  // YouTube playlists can be saved too. The canonical URL is returned so the
  // client stores that rather than a watch?v=...&list=... link.
  const youtubeUrl = normalizePlaylistUrl(url);
  if (youtubeUrl) {
    const info = await getPlaylistInfo(youtubeUrl);
    if (!info) {
      return res.status(404).json({ error: 'YouTube playlist not found' });
    }
    return res.json({
      type: 'youtube',
      url: youtubeUrl,
      name: info.name,
      images: info.thumbnail ? [{ url: info.thumbnail }] : [],
      trackCount: info.trackCount
    });
  }

  const parsed = parseSpotifyUrl(url);

  if (parsed.type === 'album') {
    const album = await getPublicAlbum(parsed.id);
    if (!album) {
      return res.status(404).json({ error: 'Album not found' });
    }
    return res.json({
      type: 'album',
      name: album.name,
      images: album.images,
      trackCount: album.totalTracks
    });
  }

  if (parsed.type === 'playlist') {
    const playlist = await getPublicPlaylist(parsed.id);
    if (!playlist) {
      return res.status(404).json({ error: 'Playlist not found' });
    }
    return res.json({
      type: 'playlist',
      name: playlist.name,
      images: playlist.images,
      owner: playlist.owner,
      trackCount: playlist.totalTracks
    });
  }

  return res
    .status(400)
    .json({ error: 'Invalid Spotify URL. Please use an album or playlist link.' });
});

export default router;
