import { db } from '../persistence/db.js';
import {
  SETTING_DEFINITIONS,
  parseSettingValue,
  setRuntimeOverride,
  describeRuntimeSettings
} from '../shared/runtimeSettings.js';
import { logger } from '../utils/logger.js';

const PREFIX = 'admin.';

/** Load saved admin overrides into memory. Call once at startup. */
export function initSettings() {
  for (const key of Object.keys(SETTING_DEFINITIONS)) {
    const saved = db.getSetting(PREFIX + key);
    if (saved === null) continue;
    try {
      setRuntimeOverride(key, saved);
    } catch {
      logger.warn(`[Settings] Ignoring invalid saved value for ${key}: ${saved}`);
    }
  }
}

export function listSettings() {
  return describeRuntimeSettings();
}

/**
 * Apply and save several settings at once. A value of null resets that setting
 * to its .env/default value. Nothing changes unless every value is valid.
 * @param {Record<string, unknown>} patch
 */
export function updateSettings(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new Error('Settings must be an object');
  }
  const entries = Object.entries(patch);
  for (const [key, value] of entries) {
    const def = SETTING_DEFINITIONS[key];
    if (!def) throw new Error(`Unknown setting: ${key}`);
    if (value !== null && parseSettingValue(def, value) === null) {
      throw new Error(`Invalid value for ${def.label}`);
    }
  }
  for (const [key, value] of entries) {
    setRuntimeOverride(key, value);
    if (value === null) {
      db.deleteSetting(PREFIX + key);
    } else {
      db.setSetting(PREFIX + key, value);
    }
  }
  return describeRuntimeSettings();
}
