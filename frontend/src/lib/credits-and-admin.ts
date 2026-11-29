import {
  type AdjustCreditsRequest,
  adminAdjustCredits,
  type CreditTransaction,
} from "@/api/admin";
import type { IdempotencyTracker } from "@/api/idempotency";
import type { components } from "@/api/types";
import { describeCreateJobError } from "@/lib/create-job-flow";
import { formatCredits } from "@/lib/utils";
import { validateAdjustCredits } from "@/lib/validation";

export type CreditTransactionKind =
  components["schemas"]["CreditTransactionKind"];

export const CREDIT_TX_KIND_LABELS: Record<CreditTransactionKind, string> = {
  reserve: "Tạm giữ dựng video",
  refund: "Hoàn trả từ job dừng",
  adjustment: "Điều chỉnh quản trị",
};

export function formatSignedCredits(amount: number): string {
  const absFormatted = formatCredits(Math.abs(amount));
  if (amount > 0) return `+${absFormatted}`;
  if (amount < 0) return `-${absFormatted}`;
  return "0";
}

export function mergeUniqueById<T extends { id: string }>(
  existing: readonly T[],
  incoming: readonly T[],
): T[] {
  const byId = new Map<string, T>();
  for (const item of existing) {
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    if (!byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values());
}

export type CreditAdjustDirection = "grant" | "deduct";

export interface ParseAdminAdjustInputParams {
  direction: CreditAdjustDirection;
  rawAmount: string;
  reason: string;
  currentBalance: number;
}

export type ParseAdminAdjustResult =
  | { ok: true; payload: AdjustCreditsRequest }
  | { ok: false; error: string };

export function parseAdminAdjustInput(
  params: ParseAdminAdjustInputParams,
): ParseAdminAdjustResult {
  const cleaned = params.rawAmount.trim();
  if (!/^\d+$/.test(cleaned)) {
    return {
      ok: false,
      error: "Nhập số lượng credit là một số nguyên dương.",
    };
  }

  const magnitude = Number.parseInt(cleaned, 10);
  if (!Number.isSafeInteger(magnitude) || magnitude <= 0) {
    return {
      ok: false,
      error: "Số lượng credit điều chỉnh phải lớn hơn 0.",
    };
  }

  const signedAmount =
    params.direction === "deduct" ? -magnitude : magnitude;

  const contractErr = validateAdjustCredits(signedAmount, params.reason);
  if (contractErr) {
    return { ok: false, error: contractErr };
  }

  const nextBalance = params.currentBalance + signedAmount;
  if (nextBalance < 0) {
    return {
      ok: false,
      error: `Không thể trừ ${formatCredits(magnitude)} credit vì số dư hiện tại chỉ còn ${formatCredits(params.currentBalance)}.`,
    };
  }

  return {
    ok: true,
    payload: {
      amount: signedAmount,
      reason: params.reason.trim(),
    },
  };
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuidFilter(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  return UUID_PATTERN.test(trimmed);
}

export async function submitAdminCreditAdjustment(
  userId: string,
  payload: AdjustCreditsRequest,
  tracker: IdempotencyTracker,
): Promise<CreditTransaction> {
  const key = tracker.getOrCreateKey({ userId, payload });
  try {
    const created = await adminAdjustCredits(userId, payload, key);
    tracker.clear();
    return created;
  } catch (err) {
    const info = describeCreateJobError(err);
    if (!info.preserveIdempotencyKey) {
      tracker.clear();
    }
    throw err;
  }
}
