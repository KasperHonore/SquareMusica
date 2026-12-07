/**
 * Admins are listed by Discord user ID in ADMIN_IDS (comma or space separated).
 * Read on every call so tests and restarts pick up changes without caching.
 * @returns {Set<string>}
 */
export function getAdminIds() {
  return new Set(
    String(process.env.ADMIN_IDS || '')
      .split(/[\s,]+/)
      .map((id) => id.trim())
      .filter(Boolean)
  );
}

/**
 * @param {{ discord_id?: string }|null|undefined} user
 * @returns {boolean}
 */
export function isAdmin(user) {
  return Boolean(user?.discord_id) && getAdminIds().has(String(user.discord_id));
}
