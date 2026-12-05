/**
 * Parse a playback position into whole seconds.
 * Accepts a number of seconds, a numeric string, or "m:ss" / "h:mm:ss".
 * @param {unknown} value
 * @returns {number|null} Seconds (>= 0), or null if it cannot be parsed
 */
export function parseTime(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : null;
  }
  if (typeof value !== 'string') return null;

  const parts = value.trim().split(':');
  if (parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  return parts.reduce((total, part) => total * 60 + Number(part), 0);
}
