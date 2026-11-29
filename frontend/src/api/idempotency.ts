export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `idem-${crypto.randomUUID()}`;
  }
  const randomPart = Math.random().toString(36).slice(2, 14);
  return `idem-${Date.now().toString(36)}-${randomPart}`;
}

function fingerprintPayload(payload: unknown): string {
  return JSON.stringify(payload ?? null);
}

export class IdempotencyTracker {
  private activeKey: string | null = null;
  private activeFingerprint: string | null = null;

  getOrCreateKey(payload?: unknown): string {
    const fingerprint = fingerprintPayload(payload);
    if (this.activeKey && this.activeFingerprint === fingerprint) {
      return this.activeKey;
    }
    this.activeKey = createIdempotencyKey();
    this.activeFingerprint = fingerprint;
    return this.activeKey;
  }

  clear(): void {
    this.activeKey = null;
    this.activeFingerprint = null;
  }
}
