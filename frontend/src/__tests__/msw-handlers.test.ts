import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { adminListUsers } from "@/api/admin";
import { getCurrentUser, loginUser, registerUser } from "@/api/auth";
import { ApiClientError } from "@/api/client";
import { getCreditBalance } from "@/api/credits";
import { createJob } from "@/api/jobs";
import { streamJobEvents } from "@/api/sse";
import { clearAuthSession, setAuthSession } from "@/lib/auth-storage";
import { mswServer } from "@/mocks/server";
import { resetMockStore } from "@/mocks/store";

describe("MSW OpenAPI & Realtime contract handlers", () => {
  before(() => {
    mswServer.listen({ onUnhandledRequest: "error" });
  });

  beforeEach(() => {
    clearAuthSession();
    resetMockStore();
  });

  after(() => {
    mswServer.close();
  });

  it("registers a new user (201 without auto-login), logs in for JWT, fetches /auth/me, and blocks non-admin from /admin/users (403)", async () => {
    const created = await registerUser({
      email: "newbie@studio.local",
      password: "mat-khau-moi-123456",
    });
    assert.equal(created.email, "newbie@studio.local");
    assert.equal(created.role, "user");

    const token = await loginUser({
      email: "newbie@studio.local",
      password: "mat-khau-moi-123456",
    });
    assert.equal(token.token_type, "bearer");
    setAuthSession(token);

    const me = await getCurrentUser();
    assert.equal(me.id, created.id);

    await assert.rejects(
      () => adminListUsers(),
      (err: unknown) => err instanceof ApiClientError && err.status === 403 && err.code === "forbidden",
    );
  });

  it("enforces Idempotency-Key on POST /jobs without double-charging credits and streams SSE job.snapshot -> completed", async () => {
    const token = await loginUser({
      email: "demo@studio.local",
      password: "studio-demo-1234",
    });
    setAuthSession(token);

    const beforeBalance = await getCreditBalance();
    const idemKey = "idem-test-key-0001";
    const payload = { mode: "text_to_video" as const, prompt: "Cảnh sương sớm Đà Lạt" };

    const job1 = await createJob(payload, idemKey);
    const job2 = await createJob(payload, idemKey);
    assert.equal(job2.id, job1.id);

    const afterBalance = await getCreditBalance();
    assert.equal(afterBalance.balance, beforeBalance.balance - 10);

    await assert.rejects(
      () => createJob({ mode: "text_to_video", prompt: "Payload khác dùng lại key" }, idemKey),
      (err: unknown) => err instanceof ApiClientError && err.status === 409 && err.code === "conflict",
    );

    const events: string[] = [];
    await streamJobEvents({
      jobId: job1.id,
      accessToken: token.access_token,
      reconnect: false,
      onJobUpdate: (_job, eventName) => {
        events.push(eventName);
      },
    });

    assert.equal(events[0], "job.snapshot");
    assert.equal(events[events.length - 1], "job.completed");
  });
});
