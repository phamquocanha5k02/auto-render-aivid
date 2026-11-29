import { adminHandlers } from "@/mocks/handlers/admin";
import { authHandlers } from "@/mocks/handlers/auth";
import { creditsHandlers } from "@/mocks/handlers/credits";
import { jobsHandlers } from "@/mocks/handlers/jobs";
import { uploadsHandlers } from "@/mocks/handlers/uploads";

export const handlers = [
  ...authHandlers,
  ...uploadsHandlers,
  ...jobsHandlers,
  ...creditsHandlers,
  ...adminHandlers,
];
