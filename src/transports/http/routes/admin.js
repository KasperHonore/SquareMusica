import { Router } from 'express';
import { authMiddleware, adminMiddleware } from '../middleware/auth.js';
import { listSettings, updateSettings } from '../../../services/settings.js';
import { updateYtDlp } from '../../../integrations/youtube.js';
import { logger } from '../../../utils/logger.js';

const router = Router();

router.use(authMiddleware, adminMiddleware);

// GET /api/admin/settings - All runtime settings with current values
router.get('/settings', (req, res) => {
  res.json({ settings: listSettings() });
});

// PUT /api/admin/settings - { key: value | null } (null resets to .env/default)
router.put('/settings', (req, res) => {
  try {
    const settings = updateSettings(req.body);
    logger.info(`[Admin] Settings changed by ${req.user.username}: ${JSON.stringify(req.body)}`);
    res.json({ settings });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// POST /api/admin/yt-dlp/update - Update yt-dlp now
router.post('/yt-dlp/update', async (req, res) => {
  const result = await updateYtDlp({ force: true });
  res.status(result.ok ? 200 : 502).json(result);
});

export default router;
