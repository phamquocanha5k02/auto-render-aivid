import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { components } from "@/api/types";
import { consumeSseBuffer, streamJobEvents } from "@/api/sse";

type Job = components["schemas"]["Job"];

function buildJob(version: number, status: Job["status"], progress: number): Job {
  return {
    id: "8b962601-44dc-47fd-80c3-526bda9ea74a",
    user_id: "11111111-1111-4111-8111-111111111111",
    source_job_id: null,
    mode: "text_to_video",
    prompt: "Ánh đèn neon phản chiếu mặt nước",
    input_image_key: null,
    status,
    progress,
    version,
    provider: "mock",
    output_url: status === "completed" ? "https://storage.local/out.mp4" : null,
    output_url_expires_at: status === "completed" ? "2026-11-29T12:00:00Z" : null,
    error_code: null,
    created_at: "2026-11-29T10:00:00Z",
    updated_at: "2026-11-29T10:00:05Z",
    started_at: "2026-11-29T10:00:01Z",
    finished_at: status === "completed" ? "2026-11-29T10:00:05Z" : null,
  };
}

describe("SSE parser & fetch stream client", () => {
  it("parses multi-chunk frames, ignores : ping comments, captures retry ms, and keeps incomplete tail", () => {
    const raw =
      "retry: 3000\n\n" +
      ": ping\n\n" +
      `event: job.snapshot\nid: 2\ndata: ${JSON.stringify({ job: buildJob(2, "processing", 35) })}\n\n` +
      "event: job.progress\nid: 3\nda";

    const parsed = consumeSseBuffer(raw);
    assert.equal(parsed.retryMs, 3000);
    assert.equal(parsed.events.length, 1);
    assert.equal(parsed.events[0]?.event, "job.snapshot");
    assert.equal(parsed.events[0]?.job.version, 2);
    assert.equal(parsed.remainder, "event: job.progress\nid: 3\nda");
  });

  it("streams with Authorization Bearer, filters out stale versions, and stops at terminal event", async () => {
    const encoder = new TextEncoder();
    let capturedAuth: string | null = null;
    let capturedAccept: string | null = null;

    const fakeFetch: typeof fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      capturedAuth = headers.get("Authorization");
      capturedAccept = headers.get("Accept");

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode("retry: 2500\n\n: ping\n\n"));
          const snapshotFrame = `event: job.snapshot\nid: 2\ndata: ${JSON.stringify({
            job: buildJob(2, "processing", 40),
          })}\n\n`;
          const bytes = encoder.encode(snapshotFrame);
          controller.enqueue(bytes.slice(0, 25));
          controller.enqueue(bytes.slice(25));

          controller.enqueue(
            encoder.encode(
              `event: job.progress\nid: 1\ndata: ${JSON.stringify({
                job: buildJob(1, "queued", 0),
              })}\n\n`,
            ),
          );

          controller.enqueue(
            encoder.encode(
              `event: job.completed\nid: 3\ndata: ${JSON.stringify({
                job: buildJob(3, "completed", 100),
              })}\n\n`,
            ),
          );
          controller.close();
        },
      });

      return new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      });
    };

    const receivedVersions: number[] = [];
    await streamJobEvents({
      jobId: "8b962601-44dc-47fd-80c3-526bda9ea74a",
      accessToken: "bearer-sse-token",
      fetchImpl: fakeFetch,
      onJobUpdate: (job) => {
        receivedVersions.push(job.version);
      },
    });

    assert.equal(capturedAuth, "Bearer bearer-sse-token");
    assert.equal(capturedAccept, "text/event-stream");
    assert.deepEqual(receivedVersions, [2, 3]);
  });
});
