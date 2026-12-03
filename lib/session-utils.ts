// Utility functions for session management
interface SessionEntry {
  uid: string;
  expiresAt: number;
}

const SESSION_STORE_SYMBOL = Symbol.for("app.internal.localSessions");

function getSessionStore(): Map<string, SessionEntry> {
  const g = globalThis as Record<symbol, Map<string, SessionEntry> | undefined>;
  if (!g[SESSION_STORE_SYMBOL]) {
    g[SESSION_STORE_SYMBOL] = new Map<string, SessionEntry>();
  }
  return g[SESSION_STORE_SYMBOL]!;
}

// 5 hours
const SESSION_TTL_MS = 5 * 60 * 60 * 1000;

/**
 * Creates a local synchronous session in memory.
 * @param username - The GitHub username/UID.
 * @returns A cryptographically secure session ID.
 */
export function createLocalSessionSync(username: string): string {
  const sessionId = crypto.randomUUID();
  const expiresAt = Date.now() + SESSION_TTL_MS;

  // Clean up any stale keys periodically or just set
  getSessionStore().set(sessionId, { uid: username, expiresAt });

  return sessionId;
}

/**
 * Synchronously validates a session ID for the WSS upgrade handler.
 * Fail-closed: returns null if missing, expired, or invalid.
 */
export function validateLocalSessionSync(sessionId: string): string | null {
  console.log(getSessionStore());
  if (!sessionId) return null;

  const session = getSessionStore().get(sessionId);
  if (!session) return null;

  // Check if expired
  if (Date.now() > session.expiresAt) {
    getSessionStore().delete(sessionId); // Evict stale session
    return null;
  }

  return session.uid;
}

/**
 * Revokes a local session immediately (e.g., on logout NOT disconnect).
 */
export function revokeLocalSessionSync(sessionId: string): void {
  getSessionStore().delete(sessionId);
}
