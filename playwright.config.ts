import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 3,
  timeout: 40000,
  use: {
    baseURL: "http://localhost:3198",
    channel: "chrome",
    reducedMotion: "reduce",
  },
  webServer: {
    command: "pnpm start -p 3198",
    url: "http://localhost:3198",
    env: { PLANNER_SANDBOX: "1" },
  },
});
