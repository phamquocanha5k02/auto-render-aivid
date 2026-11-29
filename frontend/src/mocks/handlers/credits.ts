import { http, HttpResponse } from "msw";
import {
  authenticateRequest,
  mockDb,
  paginateCursor,
  sortNewestFirst,
} from "@/mocks/store";

export const creditsHandlers = [
  http.get("*/api/v1/credits/balance", ({ request }) => {
    const auth = authenticateRequest(request);
    if ("response" in auth) return auth.response;

    return HttpResponse.json(
      { balance: auth.user.credits_balance },
      { status: 200 },
    );
  }),

  http.get("*/api/v1/credits/transactions", ({ request }) => {
    const auth = authenticateRequest(request);
    if ("response" in auth) return auth.response;

    const url = new URL(request.url);
    const userTxs = sortNewestFirst(
      mockDb.transactions.filter((tx) => tx.user_id === auth.user.id),
    );
    const page = paginateCursor(userTxs, url);
    if ("error" in page) return page.error;

    return HttpResponse.json(page, { status: 200 });
  }),
];
