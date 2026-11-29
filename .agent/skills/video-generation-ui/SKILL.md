---
name: video-generation-ui
description: Use when building or modifying AI Video Studio frontend screens, components, hooks, or MSW mocks for video creation forms, image uploads, SSE job progress streams, video galleries, or job detail pages.
---

# Video Generation UI

## Overview
Build the Kling-inspired dark studio UI (`create`, `gallery`, `jobs/[jobId]`) strictly against `frontend/src/api/types.ts` generated from `contracts/openapi.yaml` and `contracts/realtime.md`. Separate UI (`PascalCase.tsx`), hooks (`useXxx.ts`), and API clients (`kebab-case.ts`), with explicit loading, empty, and error states.

## When to Use
- Building or updating Text-to-Video / Image-to-Video forms and presigned image uploads
- Streaming job progress over SSE, handling reconnects, or polling fallback
- Rendering the user's video gallery, cursor pagination, status filters, or video preview/download
- Implementing job detail actions (cancel, retry, expired `output_url` refresh) or MSW handlers for jobs/uploads

## Contract Invariants (Quick Reference)

| Area | Required Contract Behavior |
| --- | --- |
| **Auth** | Send `Authorization: Bearer <access_token>` on protected REST and SSE calls. Never put JWT in URLs. On `401` with `error.code === "unauthorized"`, clear session and redirect to `/login` (`invalid_credentials` stays inline on login). |
| **Error Shape** | Always parse `{ error: { code, message } }` (never FastAPI `{ detail }`). Handle `402` (`insufficient_credits`), `409` (`conflict`), `413` (`payload_too_large`), `415` (`unsupported_media_type`), `422` (`validation_error`, `prompt_rejected`), `429` (`rate_limited` + `Retry-After` seconds). |
| **SSE Transport** | `GET /api/v1/jobs/{job_id}/events` via `fetch` streaming (`ReadableStream` + `TextDecoder` + `AbortController`) with `Authorization: Bearer <token>` and `Accept: text/event-stream`. **Never use native `EventSource`**. |
| **Snapshot & Ordering** | Every connect/reconnect immediately emits `event: job.snapshot` with `data: {"job": <Job>}`. Ignore `: ping` comments. Store `lastVersion` per job and **only apply a `Job` (SSE or GET) when `incoming.version > current.version`**. |
| **Job Statuses** | Exact 5-state enum: `queued \| processing \| completed \| failed \| cancelled`. Terminal states (`completed`, `failed`, `cancelled`) never transition further; close SSE immediately on terminal snapshot/event. `progress` is `0..100` (`completed` is always `100`). |
| **Image Upload** | Validate client-side (`image/jpeg \| image/png \| image/webp`, `1..10485760` bytes = 10 MiB) → `POST /api/v1/uploads/images/presign` (`{ content_type, size_bytes }`) → `PUT` to `upload_url` with **exact signed `headers`** (no Bearer header, never log `upload_url`) → pass `object_key` as `input_image_key`. |
| **Create & Retry** | Prompt `1..2000` chars. Send `Idempotency-Key` (`8..128` chars) on `POST /api/v1/jobs` and `POST /api/v1/jobs/{job_id}/retry` (reuse key only when retrying the exact same payload after network failure; generate new key per new action). |
| **Cancel vs Retry** | Cancel (`POST /api/v1/jobs/{job_id}/cancel`) only when `queued \| processing`. Retry (`POST /api/v1/jobs/{job_id}/retry`) only when `failed \| cancelled`; returns `201` with a **new `Job`** (`source_job_id` = old job ID) while the old job stays terminal — navigate/subscribe to the new job. |
| **Gallery & Video URL** | Cursor pagination only: `GET /api/v1/jobs?limit=20&cursor=<next_cursor>&status=<optional>` → `{ items, next_cursor }` (treat `next_cursor` as opaque). When `output_url_expires_at` passes or video playback 403s, re-fetch `GET /api/v1/jobs/{job_id}` for a fresh `output_url`. |

## Reference Pattern: Version-Guarded Fetch SSE

```ts
export function applyIncomingJob<T extends { id: string; version: number }>(
  current: T | null,
  incoming: T,
): T {
  if (current && current.id === incoming.id && incoming.version <= current.version) {
    return current; // Discard stale or duplicate snapshot/event
  }
  return incoming;
}
```

Stream loop rules for `GET /api/v1/jobs/{job_id}/events`:
1. Pass `Authorization: Bearer ${token}`, `Accept: text/event-stream`, and `AbortController.signal`.
2. Check HTTP status before reading body: `401` → session expired handler (no retry); `404` → surface not found (no retry); `429` → wait `Number(headers.get("Retry-After")) * 1000` ms before retry.
3. Split UTF-8 chunks on blank lines (`\r?\n\r?\n`). Update base delay if `retry: <ms>` is received; ignore `: ping` lines; parse `data:` JSON `{ job }` and merge via `applyIncomingJob`.
4. If `job.status` is `completed | failed | cancelled`, abort/close the stream and do not reconnect.
5. On network drop while non-terminal, reconnect with exponential backoff + jitter; rely on the server's fresh `job.snapshot` rather than event replay.

## Common Mistakes & Red Flags
- Using `new EventSource(...)` or appending `?token=` to the SSE URL → violates auth & security rules; always use `fetch` streaming with `Authorization: Bearer`.
- Comparing `updated_at` or `progress` instead of `job.version > current.version` → causes race bugs between `job.snapshot`, live events, and `GET /jobs/{job_id}`.
- Spelling status as `canceled` or `succeeded` → contract uses `cancelled` and `completed`.
- Mutating the failed job in place on retry → `POST /jobs/{job_id}/retry` creates a **new** job (`201`) with `source_job_id`.
- Inventing extra request fields (aspect ratio, duration, negative prompt) not present in `contracts/openapi.yaml` → record proposals in `frontend/CONTRACT_REQUESTS.md` instead.
