import { setupWorker } from "msw/browser";
import { handlers } from "@/mocks/handlers";

export const mswWorker = setupWorker(...handlers);
