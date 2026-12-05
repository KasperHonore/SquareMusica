/**
 * Playback volume helpers shared by the player and every transport.
 *
 * Volume is a whole-number percentage of the source loudness: 100 plays the
 * track unchanged, 0 is silent. Values above 100 are not offered because they
 * amplify past the source and clip.
 */
export const MIN_VOLUME = 0;
export const MAX_VOLUME = 100;

/**
 * Parse a volume value from any transport into a clamped integer.
 * @param {unknown} value - Number or numeric string
 * @returns {number|null} Integer in [MIN_VOLUME, MAX_VOLUME], or null if not numeric
 */
export function parseVolume(value) {
  let n = NaN;
  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string' && value.trim() !== '') {
    n = Number(value);
  }
  if (!Number.isFinite(n)) return null;
  return Math.min(MAX_VOLUME, Math.max(MIN_VOLUME, Math.round(n)));
}

/**
 * Starting volume, from DEFAULT_VOLUME. Unset or invalid keeps full volume, which
 * is the behaviour from before volume control existed.
 * @returns {number}
 */
export function getDefaultVolume() {
  return parseVolume(process.env.DEFAULT_VOLUME) ?? MAX_VOLUME;
}
