import type { components } from "@/api/types";

type TokenResponse = components["schemas"]["TokenResponse"];

export interface StoredAuthSession {
  accessToken: string;
  expiresAtMs: number;
}

const STORAGE_KEY = "ai_video_studio.auth_session.v1";

let memorySession: StoredAuthSession | null = null;

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function setAuthSession(token: TokenResponse): StoredAuthSession {
  const session: StoredAuthSession = {
    accessToken: token.access_token,
    expiresAtMs: Date.now() + token.expires_in * 1000,
  };
  memorySession = session;
  if (canUseStorage()) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage quota errors; in-memory session remains active.
    }
  }
  return session;
}

export function getAuthSession(): StoredAuthSession | null {
  if (memorySession) {
    if (memorySession.expiresAtMs <= Date.now()) {
      clearAuthSession();
      return null;
    }
    return memorySession;
  }

  if (!canUseStorage()) {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "accessToken" in parsed &&
      "expiresAtMs" in parsed &&
      typeof parsed.accessToken === "string" &&
      typeof parsed.expiresAtMs === "number"
    ) {
      if (parsed.expiresAtMs <= Date.now()) {
        clearAuthSession();
        return null;
      }
      memorySession = {
        accessToken: parsed.accessToken,
        expiresAtMs: parsed.expiresAtMs,
      };
      return memorySession;
    }
  } catch {
    clearAuthSession();
  }

  return null;
}

export function getAccessToken(): string | null {
  return getAuthSession()?.accessToken ?? null;
}

export function clearAuthSession(): void {
  memorySession = null;
  if (canUseStorage()) {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage cleanup errors.
    }
  }
}
