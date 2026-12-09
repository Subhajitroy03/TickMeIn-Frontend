import { normalizeAdminProfile } from "./permissions";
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

export function isTokenExpired(expiresAtStr?: string | null): boolean {
  if (!expiresAtStr) {
    if (typeof window === "undefined") return false;
    expiresAtStr = localStorage.getItem(EXPIRES_AT_KEY) || sessionStorage.getItem(EXPIRES_AT_KEY);
  }
  if (!expiresAtStr) return false;
  try {
    const expiresAt = new Date(expiresAtStr).getTime();
    if (Number.isNaN(expiresAt)) return false;
    // Add small buffer of 5 seconds to prevent edge-case race conditions
    return Date.now() >= expiresAt - 5000;
  } catch {
    return false;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
  if (!token) return null;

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
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(EXPIRES_AT_KEY, expiresAt);
    localStorage.setItem(PROFILE_KEY, serialized);

    // Also mirror to sessionStorage for session continuity
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(EXPIRES_AT_KEY, expiresAt);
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
