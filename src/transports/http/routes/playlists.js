import { Router } from 'express';
import { randomUUID } from 'crypto';
import { db } from '../../../persistence/db.js';
import { authMiddleware, adminMiddleware } from '../middleware/auth.js';
import { parseSpotifyUrl } from '../../../integrations/spotify.js';
import { normalizePlaylistUrl } from '../../../integrations/youtube.js';
import {
  getYouTubePlaylistCached,
  getSpotifyPlaylistCached,
  getSpotifyAlbumCached
} from '../../../services/listCache.js';
import { logger } from '../../../utils/logger.js';
import {
  canDeletePlaylist,
  isIdList,
  parsePlaylistName
} from '../../../shared/playlistOwnership.js';

const router = Router();

// All playlist routes require authentication
router.use(authMiddleware);

// GET /api/playlists - Get all playlists
router.get('/', (req, res) => {
  try {
    const playlists = db.getPlaylists();
    res.json(playlists);
  } catch (error) {
    logger.error('[Playlists API] Get failed:', error);
    res.status(500).json({ error: 'Failed to fetch playlists' });
  }
});

// POST /api/playlists - Create a new playlist
router.post('/', (req, res) => {
  try {
    const { name, spotifyUrl, coverImage } = req.body;

    if (!name || !spotifyUrl) {
      return res.status(400).json({ error: 'Name and Spotify URL are required' });
    }

    const id = 'playlist_' + Date.now().toString(36) + randomUUID().slice(0, 8);
    const createdBy = req.user.username;
    const playlist = db.createPlaylist(id, name, spotifyUrl, coverImage, createdBy);

    if (!playlist) {
      return res.status(500).json({ error: 'Failed to create playlist' });
    }

    res.status(201).json(playlist);
  } catch (error) {
    logger.error('[Playlists API] Create failed:', error);
    res.status(500).json({ error: 'Failed to create playlist' });
  }
});

// GET /api/playlists/:id/tracks - Get tracks from a playlist's Spotify URL
router.get('/:id/tracks', async (req, res) => {
  try {
    const { id } = req.params;
    const playlist = db.getPlaylistById(id);

    if (!playlist) {
      return res.status(404).json({ error: 'Playlist not found' });
    }

    // Saved YouTube playlists live in the same column as Spotify ones. Their
    // videos are mapped onto the track shape the web UI renders.
    const youtubeUrl = normalizePlaylistUrl(playlist.spotify_url);
    if (youtubeUrl) {
      const tracks = (await getYouTubePlaylistCached(youtubeUrl)).map((t) => ({
        spotifyId: t.url,
        title: t.title,
        artists: [t.channel],
        durationMs: (t.duration || 0) * 1000,
        albumArt: t.thumbnail,
        spotifyUrl: t.url
      }));
      return res.json({
        playlistId: id,
        name: playlist.name,
        coverImage: playlist.cover_image,
        tracks,
        total: tracks.length,
        truncated: false
      });
    }

    const { type, id: spotifyId } = parseSpotifyUrl(playlist.spotify_url);

    if (type !== 'playlist' && type !== 'album') {
      return res.status(400).json({ error: 'Invalid Spotify URL type' });
    }

    // Get tracks based on type (playlist or album)
    const result =
      type === 'playlist'
        ? await getSpotifyPlaylistCached(spotifyId)
        : await getSpotifyAlbumCached(spotifyId);

    res.json({
      playlistId: id,
      name: playlist.name,
      coverImage: playlist.cover_image,
      tracks: result.tracks,
      total: result.total,
      truncated: result.truncated
    });
  } catch (error) {
    logger.error('[Playlists API] Get tracks failed:', error);
    res.status(500).json({ error: 'Failed to fetch playlist tracks' });
  }
});

// PUT /api/playlists/order - Set the sidebar order (admin only). Body: { ids }
router.put('/order', adminMiddleware, (req, res) => {
  const { ids } = req.body || {};
  if (!isIdList(ids)) {
    return res.status(400).json({ error: 'ids must be a list of unique playlist ids' });
  }
  if (!db.reorderPlaylists(ids)) {
    return res.status(500).json({ error: 'Failed to reorder playlists' });
  }
  res.json({ success: true });
});

// PATCH /api/playlists/:id - Rename a playlist (admin only). Body: { name }
router.patch('/:id', adminMiddleware, (req, res) => {
  const name = parsePlaylistName(req.body?.name);
  if (!name) {
    return res.status(400).json({ error: 'Playlist name must be 1-100 characters' });
  }
  if (!db.renamePlaylist(req.params.id, name)) {
    return res.status(404).json({ error: 'Playlist not found' });
  }
  res.json(db.getPlaylistById(req.params.id));
});

// DELETE /api/playlists/:id - Delete a playlist
router.delete('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const playlist = db.getPlaylistById(id);

    if (!playlist) {
      return res.status(404).json({ error: 'Playlist not found' });
    }
    if (!canDeletePlaylist(playlist, req.user)) {
      return res
        .status(403)
        .json({ error: 'Only the creator or an admin can delete this playlist' });
    }

    if (!db.deletePlaylist(id)) {
      return res.status(404).json({ error: 'Playlist not found' });
    }

    res.json({ success: true });
  } catch (error) {
    logger.error('[Playlists API] Delete failed:', error);
    res.status(500).json({ error: 'Failed to delete playlist' });
  }
});

export default router;
