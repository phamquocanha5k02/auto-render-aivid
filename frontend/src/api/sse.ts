import type { components } from "@/api/types";
import { ApiClientError, getApiBaseUrl, parseApiError } from "@/api/client";
import { applyIncomingJob, isTerminalJobStatus } from "@/lib/job-state";

type Job = components["schemas"]["Job"];

export type JobSseEventName =
  | "job.snapshot"
  | "job.progress"
  | "job.completed"
  | "job.failed"
  | "job.cancelled";

export interface ParsedJobSseEvent {
  event: JobSseEventName | string;
  id: string | null;
  job: Job;
}

export interface SseBufferParseResult {
  events: ParsedJobSseEvent[];
  retryMs: number | null;
  remainder: string;
}

function isJobObject(value: unknown): value is Job {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    "status" in value &&
    "version" in value &&
    typeof value.id === "string" &&
    typeof value.status === "string" &&
    typeof value.version === "number"
  );
}

export function consumeSseBuffer(buffer: string): SseBufferParseResult {
  const events: ParsedJobSseEvent[] = [];
  let retryMs: number | null = null;

  const normalized = buffer.replace(/\r\n/g, "\n");
  const blocks = normalized.split("\n\n");
  const remainder = blocks.pop() ?? "";

  for (const block of blocks) {
    if (!block.trim()) continue;

    let eventName = "message";
    let eventId: string | null = null;
    const dataLines: string[] = [];

    for (const line of block.split("\n")) {
      if (!line || line.startsWith(":")) {
        // Comment / heartbeat (: ping) -> ignore
        continue;
      }

      const colonIdx = line.indexOf(":");
      const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
      const rawValue = colonIdx === -1 ? "" : line.slice(colonIdx + 1);
      const value = rawValue.startsWith(" ") ? rawValue.slice(1) : rawValue;

      if (field === "event") {
        eventName = value;
      } else if (field === "id") {
        eventId = value;
      } else if (field === "retry") {
        const parsedRetry = Number.parseInt(value, 10);
        if (Number.isFinite(parsedRetry) && parsedRetry >= 0) {
          retryMs = parsedRetry;
        }
      } else if (field === "data") {
        dataLines.push(value);
      }
    }

    if (dataLines.length === 0) continue;

    try {
      const parsedData: unknown = JSON.parse(dataLines.join("\n"));
      if (
        typeof parsedData === "object" &&
        parsedData !== null &&
        "job" in parsedData &&
        isJobObject(parsedData.job)
      ) {
        events.push({
          event: eventName,
          id: eventId,
          job: parsedData.job,
        });
      }
    } catch {
      // Malformed frame ignored safely; DB snapshot on reconnect remains source of truth.
    }
  }

  return { events, retryMs, remainder };
}

export interface StreamJobEventsOptions {
  jobId: string;
  accessToken: string;
  initialJob?: Job | null;
  signal?: AbortSignal;
  reconnect?: boolean;
  maxReconnectAttempts?: number;
  fetchImpl?: typeof fetch;
  onJobUpdate: (job: Job, eventName: string) => void;
  onConnectionChange?: (state: "connecting" | "live" | "reconnecting" | "closed") => void;
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function streamJobEvents(options: StreamJobEventsOptions): Promise<void> {
  const {
    jobId,
    accessToken,
    initialJob = null,
    signal,
    reconnect = true,
    maxReconnectAttempts = 6,
    fetchImpl = fetch,
    onJobUpdate,
    onConnectionChange,
  } = options;

  let currentJob: Job | null = initialJob;
  let baseRetryMs = 3000;
  let attempt = 0;

  while (!signal?.aborted) {
    onConnectionChange?.(attempt === 0 ? "connecting" : "reconnecting");

    const streamAbort = new AbortController();
    const forwardAbort = () => streamAbort.abort();
    signal?.addEventListener("abort", forwardAbort, { once: true });

    const headers = new Headers({
      Authorization: `Bearer ${accessToken}`,
      Accept: "text/event-stream",
    });
    if (currentJob) {
      headers.set("Last-Event-ID", String(currentJob.version));
    }

    let reachedTerminal = false;

    try {
      const response = await fetchImpl(
        `${getApiBaseUrl()}/jobs/${encodeURIComponent(jobId)}/events`,
        {
          method: "GET",
          headers,
          signal: streamAbort.signal,
        },
      );

      if (!response.ok) {
        const apiErr = await parseApiError(response);
        if (apiErr.status === 429 && reconnect && attempt < maxReconnectAttempts) {
          attempt += 1;
          const waitMs = (apiErr.retryAfterSeconds ?? 3) * 1000;
          await waitWithAbort(waitMs, signal);
          continue;
        }
        throw apiErr;
      }

      if (!response.body) {
        throw new ApiClientError({
          status: 500,
          code: "stream_unavailable",
          message: "Trình duyệt hoặc máy chủ không hỗ trợ luồng tiến độ trực tiếp.",
        });
      }

      onConnectionChange?.("live");
      attempt = 0;

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let textBuffer = "";

      while (!signal?.aborted) {
        const { value, done } = await reader.read();
        if (done) {
          textBuffer += decoder.decode();
        } else {
          textBuffer += decoder.decode(value, { stream: true });
        }

        const parsed = consumeSseBuffer(done ? `${textBuffer}\n\n` : textBuffer);
        textBuffer = parsed.remainder;

        if (parsed.retryMs !== null) {
          baseRetryMs = parsed.retryMs;
        }

        for (const item of parsed.events) {
          const nextJob = applyIncomingJob(currentJob, item.job);
          if (nextJob !== currentJob) {
            currentJob = nextJob;
            onJobUpdate(nextJob, item.event);
          }
          if (isTerminalJobStatus(item.job.status)) {
            reachedTerminal = true;
            streamAbort.abort();
            break;
          }
        }

        if (done || reachedTerminal) {
          break;
        }
      }
    } catch (err) {
      if (signal?.aborted || reachedTerminal) {
        break;
      }
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 403 || err.status === 404)) {
        onConnectionChange?.("closed");
        throw err;
      }
      if (!reconnect || attempt >= maxReconnectAttempts) {
        onConnectionChange?.("closed");
        throw err;
      }
      attempt += 1;
      const exponential = Math.min(baseRetryMs * 2 ** (attempt - 1), 30_000);
      const jitter = Math.floor(Math.random() * 600);
      await waitWithAbort(exponential + jitter, signal);
      continue;
    } finally {
      signal?.removeEventListener("abort", forwardAbort);
    }

    if (reachedTerminal || !reconnect) {
      break;
    }

    // Server closed stream before terminal state -> reconnect with backoff + jitter
    attempt += 1;
    if (attempt > maxReconnectAttempts) {
      onConnectionChange?.("closed");
      throw new ApiClientError({
        status: 0,
        code: "stream_disconnected",
        message: "Mất kết nối luồng tiến độ trực tiếp.",
      });
    }
    const jitter = Math.floor(Math.random() * 500);
    await waitWithAbort(baseRetryMs + jitter, signal);
  }

  onConnectionChange?.("closed");
}
