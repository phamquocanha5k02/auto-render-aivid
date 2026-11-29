import { http, HttpResponse } from "msw";
import type { components } from "@/api/types";
import { validateLoginInput, validateRegisterInput } from "@/lib/validation";
import { authenticateRequest, errorJson, mockDb, toPublicUser } from "@/mocks/store";

type RegisterRequest = components["schemas"]["RegisterRequest"];
type LoginRequest = components["schemas"]["LoginRequest"];
type TokenResponse = components["schemas"]["TokenResponse"];

export const authHandlers = [
  http.post("*/api/v1/auth/register", async ({ request }) => {
    let body: RegisterRequest;
    try {
      body = (await request.json()) as RegisterRequest;
    } catch {
      return errorJson(422, "validation_error", "Dữ liệu đăng ký không hợp lệ.");
    }

    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";
    const validationError = validateRegisterInput(email, password);
    if (validationError) {
      return errorJson(422, "validation_error", validationError);
    }

    for (const existing of mockDb.users.values()) {
      if (existing.email.toLowerCase() === email) {
        return errorJson(409, "conflict", "Email này đã được đăng ký.");
      }
    }

    const now = new Date().toISOString();
    const userId = crypto.randomUUID();
    const initialCredits = 100;
    const newUser = {
      id: userId,
      email,
      password,
      role: "user" as const,
      credits_balance: initialCredits,
      created_at: now,
    };
    mockDb.users.set(userId, newUser);
    mockDb.transactions.unshift({
      id: crypto.randomUUID(),
      user_id: userId,
      job_id: null,
      kind: "adjustment",
      amount: initialCredits,
      balance_after: initialCredits,
      actor_user_id: null,
      reason: "Tặng credit chào mừng tài khoản mới",
      created_at: now,
    });

    return HttpResponse.json(toPublicUser(newUser), { status: 201 });
  }),

  http.post("*/api/v1/auth/login", async ({ request }) => {
    let body: LoginRequest;
    try {
      body = (await request.json()) as LoginRequest;
    } catch {
      return errorJson(422, "validation_error", "Dữ liệu đăng nhập không hợp lệ.");
    }

    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";
    const validationError = validateLoginInput(email, password);
    if (validationError) {
      return errorJson(422, "validation_error", validationError);
    }

    const matchedUser = Array.from(mockDb.users.values()).find(
      (u) => u.email.toLowerCase() === email && u.password === password,
    );

    if (!matchedUser) {
      return errorJson(401, "invalid_credentials", "Thông tin đăng nhập không đúng.");
    }

    const expiresIn = 3600;
    const accessToken = `mock-jwt-${matchedUser.id}-${crypto.randomUUID()}`;
    mockDb.tokens.set(accessToken, {
      userId: matchedUser.id,
      expiresAtMs: Date.now() + expiresIn * 1000,
    });

    const tokenResponse: TokenResponse = {
      access_token: accessToken,
      token_type: "bearer",
      expires_in: expiresIn,
    };
    return HttpResponse.json(tokenResponse, { status: 200 });
  }),

  http.get("*/api/v1/auth/me", ({ request }) => {
    const auth = authenticateRequest(request);
    if ("response" in auth) return auth.response;
    return HttpResponse.json(toPublicUser(auth.user), { status: 200 });
  }),
];
