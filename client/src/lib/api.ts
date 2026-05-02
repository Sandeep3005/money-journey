/**
 * API fetch wrapper for Money Journey client.
 *
 * D-18: Session is in-memory only — no cookies, no localStorage, no tokens stored.
 * Instead, the logged-in user's ID is injected as an x-session-user-id header on
 * every request. The server re-validates this ID against the DB on each call
 * (RESEARCH.md: In-Memory Session pattern).
 *
 * Usage:
 *   const journeys = await apiFetch<Journey[]>('/journeys');
 *   await apiFetch('/journeys', { method: 'POST', body: JSON.stringify(data) });
 */

/** Module-level user ID — synced by AuthContext on login/logout */
let _userId: number | null = null;

/**
 * Set the current user ID for API requests.
 * Called by AuthContext.login() and AuthContext.logout().
 * Keeps the API wrapper in sync with auth state without React dependency.
 */
export function setApiUserId(id: number | null): void {
  _userId = id;
}

/**
 * Fetch wrapper that:
 * 1. Prepends /api to all paths
 * 2. Sets Content-Type: application/json
 * 3. Injects x-session-user-id header when logged in (AUTH-04)
 * 4. Throws on non-OK responses with server error message
 * 5. Returns undefined for 204 No Content responses
 */
export async function apiFetch<T = unknown>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string> ?? {}),
  };

  // Inject x-session-user-id when a user is logged in (D-18, AUTH-04)
  if (_userId !== null) {
    headers['x-session-user-id'] = String(_userId);
  }

  const res = await fetch(`/api${path}`, { ...init, headers });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }

  // 204 No Content — return undefined (e.g., DELETE responses)
  if (res.status === 204) return undefined as T;

  return res.json() as Promise<T>;
}
