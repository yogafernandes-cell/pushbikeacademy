import { getSafeNextPath } from "@/lib/auth/redirect";

const STORAGE_KEY = "pba_pending_auth_next";
const TTL_MS = 15 * 60 * 1000;

export function savePendingAuthNext(nextPath: string) {
  if (typeof window === "undefined") return;
  const safePath = getSafeNextPath(nextPath);
  if (safePath === "/dashboard") {
    clearPendingAuthNext();
    return;
  }
  try {
    const payload = JSON.stringify({ path: safePath, expiresAt: Date.now() + TTL_MS });
    window.localStorage.setItem(STORAGE_KEY, payload);
  } catch {
    // Ignore storage errors in restricted browser modes
  }
}

export function consumePendingAuthNext(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    window.localStorage.removeItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { path?: unknown; expiresAt?: unknown };
    if (typeof parsed.expiresAt !== "number" || Date.now() > parsed.expiresAt) return null;
    if (typeof parsed.path !== "string") return null;
    const safePath = getSafeNextPath(parsed.path, "");
    return safePath || null;
  } catch {
    return null;
  }
}

export function clearPendingAuthNext() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
