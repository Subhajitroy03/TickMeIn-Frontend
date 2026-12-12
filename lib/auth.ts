import { hasRbacProfileShape, normalizeAdminProfile } from "./permissions";
import type { AdminUser } from "./types";

const TOKEN_KEY = "tickmein_admin_jwt_token";
const EXPIRES_AT_KEY = "tickmein_admin_token_expires_at";
const PROFILE_KEY = "tickmein_admin_profile";

// Handlers for unauthorized / expired token events
type UnauthorizedHandler = () => void;
const unauthorizedHandlers: Set<UnauthorizedHandler> = new Set();

export function onUnauthorized(handler: UnauthorizedHandler): () => void {
  unauthorizedHandlers.add(handler);
  return () => {
    unauthorizedHandlers.delete(handler);
  };
}

export function notifyUnauthorized(): void {
  clearStoredAuth();
  unauthorizedHandlers.forEach((handler) => {
    try {
      handler();
    } catch (e) {
      console.error("Error in unauthorized handler", e);
    }
  });
}

function getRawStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") {
    return null;
  }
  return trimmed;
}

function parseExpirationMs(expiresAtStr: string): number | null {
  const trimmed = expiresAtStr.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") return null;
  const asNum = Number(trimmed);
  if (Number.isFinite(asNum) && asNum > 0) {
    return asNum < 1e12 ? asNum * 1000 : asNum;
  }
  const parsed = new Date(trimmed).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}

function getJwtExpirationMs(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[1]) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const decoded =
      typeof atob === "function"
        ? atob(padded)
        : Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(decoded) as { exp?: unknown };
    if (typeof payload.exp === "number" && Number.isFinite(payload.exp)) {
      return payload.exp * 1000;
    }
  } catch {
    return null;
  }
  return null;
}

export function isTokenExpired(expiresAtStr?: string | null): boolean {
  let expirationMs: number | null = null;

  if (expiresAtStr) {
    expirationMs = parseExpirationMs(expiresAtStr);
  } else if (typeof window !== "undefined") {
    const storedExpiresAt =
      localStorage.getItem(EXPIRES_AT_KEY) || sessionStorage.getItem(EXPIRES_AT_KEY);
    if (storedExpiresAt) {
      expirationMs = parseExpirationMs(storedExpiresAt);
    }
    if (expirationMs === null) {
      const rawToken = getRawStoredToken();
      if (rawToken) {
        expirationMs = getJwtExpirationMs(rawToken);
      }
    }
  }

  if (expirationMs === null) return false;
  // Add small buffer of 5 seconds to prevent edge-case race conditions
  return Date.now() >= expirationMs - 5000;
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  const token = getRawStoredToken();
  if (!token) {
    if (localStorage.getItem(TOKEN_KEY) !== null || sessionStorage.getItem(TOKEN_KEY) !== null) {
      clearStoredAuth();
    }
    return null;
  }

  if (isTokenExpired()) {
    clearStoredAuth();
    return null;
  }
  return token;
}

export function getStoredExpiresAt(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(EXPIRES_AT_KEY) || sessionStorage.getItem(EXPIRES_AT_KEY);
}

export function getStoredAdmin(): AdminUser | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(PROFILE_KEY) || sessionStorage.getItem(PROFILE_KEY);
  if (!raw) return null;
  try {
    return normalizeAdminProfile(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function getStoredRawAdmin(): unknown {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(PROFILE_KEY) || sessionStorage.getItem(PROFILE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setStoredAuth(token: string, expiresAt: string, admin: AdminUser): void {
  if (typeof window === "undefined") return;
  try {
    const normalized = normalizeAdminProfile(admin) || admin;
    const serialized = JSON.stringify(normalized);
    const hasValidExpiresAt =
      typeof expiresAt === "string" &&
      expiresAt.trim().length > 0 &&
      expiresAt.trim() !== "undefined" &&
      expiresAt.trim() !== "null";

    localStorage.setItem(TOKEN_KEY, token);
    if (hasValidExpiresAt) localStorage.setItem(EXPIRES_AT_KEY, expiresAt);
    else localStorage.removeItem(EXPIRES_AT_KEY);
    localStorage.setItem(PROFILE_KEY, serialized);

    // Also mirror to sessionStorage for session continuity
    sessionStorage.setItem(TOKEN_KEY, token);
    if (hasValidExpiresAt) sessionStorage.setItem(EXPIRES_AT_KEY, expiresAt);
    else sessionStorage.removeItem(EXPIRES_AT_KEY);
    sessionStorage.setItem(PROFILE_KEY, serialized);
  } catch (e) {
    console.error("Failed to store auth data", e);
  }
}

export function updateStoredAdmin(admin: AdminUser): void {
  if (typeof window === "undefined") return;
  try {
    const normalized = normalizeAdminProfile(admin) || admin;
    const serialized = JSON.stringify(normalized);
    localStorage.setItem(PROFILE_KEY, serialized);
    sessionStorage.setItem(PROFILE_KEY, serialized);
  } catch (e) {
    console.error("Failed to update stored admin profile", e);
  }
}

export function clearStoredAuth(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EXPIRES_AT_KEY);
    localStorage.removeItem(PROFILE_KEY);

    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EXPIRES_AT_KEY);
    sessionStorage.removeItem(PROFILE_KEY);
  } catch (e) {
    console.error("Failed to clear auth data", e);
  }
}

export interface InitialSessionResult {
  authenticated: boolean;
  admin: AdminUser | null;
  reason: "no_token" | "verified" | "unauthorized" | "cached_offline" | "unverified";
}

/**
 * Checks whether a valid admin token is present before deciding whether to
 * hydrate the portal or route to the login page.
 */
export async function verifyStoredSession(
  fetchProfile: () => Promise<AdminUser>
): Promise<InitialSessionResult> {
  const token = getStoredToken();
  if (!token) {
    clearStoredAuth();
    return { authenticated: false, admin: null, reason: "no_token" };
  }

  try {
    const profile = await fetchProfile();
    updateStoredAdmin(profile);
    return { authenticated: true, admin: profile, reason: "verified" };
  } catch (err: unknown) {
    const status =
      err && typeof err === "object" && "status" in err && typeof (err as { status?: unknown }).status === "number"
        ? (err as { status: number }).status
        : null;

    if (status === 401) {
      clearStoredAuth();
      return { authenticated: false, admin: null, reason: "unauthorized" };
    }

    const rawCached = getStoredRawAdmin();
    const cachedProfile = getStoredAdmin();
    if (cachedProfile && hasRbacProfileShape(rawCached)) {
      return { authenticated: true, admin: cachedProfile, reason: "cached_offline" };
    }

    return { authenticated: false, admin: null, reason: "unverified" };
  }
}
