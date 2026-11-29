import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { apiRequest, ApiClientError, onSessionUnauthorized } from "@/api/client";
import { clearAuthSession, getAccessToken, setAuthSession } from "@/lib/auth-storage";

describe("apiRequest & ApiClientError", () => {
  beforeEach(() => {
    clearAuthSession();
  });

  it("attaches Authorization Bearer header when session has an access token and never puts token in URL", async () => {
    setAuthSession({ access_token: "jwt-secret-token", token_type: "bearer", expires_in: 3600 });

    let capturedUrl = "";
    let capturedAuthHeader: string | null = null;

    const fakeFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      const headers = new Headers(init?.headers);
      capturedAuthHeader = headers.get("Authorization");
      return new Response(
        JSON.stringify({
          id: "11111111-1111-4111-8111-111111111111",
          email: "studio@example.com",
          role: "user",
          created_at: "2026-11-29T10:00:00Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const user = await apiRequest<{ email: string }>("/auth/me", { fetchImpl: fakeFetch });

    assert.equal(user.email, "studio@example.com");
    assert.equal(capturedAuthHeader, "Bearer jwt-secret-token");
    assert.equal(capturedUrl.includes("jwt-secret-token"), false);
    assert.equal(capturedUrl.includes("/api/v1/auth/me"), true);
  });

  it("parses { error: { code, message } } and Retry-After seconds on 429 rate_limited", async () => {
    const fakeFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: { code: "rate_limited", message: "Thử lại sau ít giây." },
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": "12",
          },
        },
      );

    await assert.rejects(
      () => apiRequest("/jobs", { fetchImpl: fakeFetch }),
      (err: unknown) => {
        assert.ok(err instanceof ApiClientError);
        assert.equal(err.status, 429);
        assert.equal(err.code, "rate_limited");
        assert.equal(err.message, "Thử lại sau ít giây.");
        assert.equal(err.retryAfterSeconds, 12);
        return true;
      },
    );
  });

  it("clears session and notifies unauthorized subscribers on 401 unauthorized, but NOT on 401 invalid_credentials", async () => {
    setAuthSession({ access_token: "expired-jwt", token_type: "bearer", expires_in: 3600 });
    let unauthorizedCalls = 0;
    const unsubscribe = onSessionUnauthorized(() => {
      unauthorizedCalls += 1;
    });

    const invalidCredsFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: { code: "invalid_credentials", message: "Thông tin đăng nhập không đúng." },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      );

    await assert.rejects(
      () => apiRequest("/auth/login", { method: "POST", auth: false, fetchImpl: invalidCredsFetch }),
      (err: unknown) => err instanceof ApiClientError && err.code === "invalid_credentials",
    );

    assert.equal(getAccessToken(), "expired-jwt");
    assert.equal(unauthorizedCalls, 0);

    const expiredFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: { code: "unauthorized", message: "Cần đăng nhập." },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      );

    await assert.rejects(
      () => apiRequest("/auth/me", { fetchImpl: expiredFetch }),
      (err: unknown) => err instanceof ApiClientError && err.code === "unauthorized",
    );

    assert.equal(getAccessToken(), null);
    assert.equal(unauthorizedCalls, 1);
    unsubscribe();
  });
});
