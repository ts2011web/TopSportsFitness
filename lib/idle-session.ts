export const IDLE_LIMIT_MS = 60 * 60 * 1000;
export const IDLE_WARNING_MS = 5 * 60 * 1000;
// This only identifies the local activity record. Authorization is always server-side.
export function sessionIdentity(token: string): {id: string; issued: number} | null {
 try {
  const claims = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
  return typeof claims.session_id === 'string' && Number.isFinite(claims.iat)
   ? {id: claims.session_id, issued: claims.iat * 1000} : null;
 } catch { return null; }
}
export function remainingIdleTime(lastActivity: number, now: number): number {
 return Number.isFinite(lastActivity) && lastActivity > 0 && lastActivity <= now + 5000
  ? Math.max(0, IDLE_LIMIT_MS - (now - lastActivity)) : 0;
}
