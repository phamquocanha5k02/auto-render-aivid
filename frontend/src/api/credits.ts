import type { components } from "@/api/types";
import { apiRequest } from "@/api/client";

export type CreditBalance = components["schemas"]["CreditBalance"];
export type CreditTransaction = components["schemas"]["CreditTransaction"];
export type CreditTransactionPage = components["schemas"]["CreditTransactionPage"];

export function getCreditBalance(): Promise<CreditBalance> {
  return apiRequest<CreditBalance>("/credits/balance", {
    method: "GET",
  });
}

export interface ListCreditTransactionsParams {
  limit?: number;
  cursor?: string | null;
}

export function listCreditTransactions(
  params: ListCreditTransactionsParams = {},
): Promise<CreditTransactionPage> {
  return apiRequest<CreditTransactionPage>("/credits/transactions", {
    method: "GET",
    query: {
      limit: params.limit,
      cursor: params.cursor ?? undefined,
    },
  });
}
