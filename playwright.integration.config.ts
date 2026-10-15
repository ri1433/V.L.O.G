import { defineConfig, devices } from "@playwright/test";

import { appOrigin, localIntegrationConfig } from "./tests/integration/config";

const backend = localIntegrationConfig();
if (process.env.DEBUG || process.env.PWDEBUG) {
  throw new Error("Disable debugging for account integration tests: debug output can contain authentication links.");
}
// Do not capture DOM snapshots in automatic failure context. The pinned runner
// supports this switch; preserveOutput also removes temporary failure artifacts.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = "1";

export default defineConfig({
  testDir: "./tests/integration",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  forbidOnly: true,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: "./tests/integration/safe-reporter.ts",
  quiet: true,
  captureGitInfo: { commit: false, diff: false },
  outputDir: "test-results/integration",
  preserveOutput: "never",
  use: {
    baseURL: appOrigin,
    trace: "off",
    screenshot: "off",
    video: "off",
    actionTimeout: 15_000,
    navigationTimeout: 20_000,
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
      // Synthetic camera/audio only. No personal device content enters this suite.
      args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
    },
  },
  projects: [{ name: "local-chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // This replaces .next output. Do not run builds or another browser suite
    // concurrently; rebuild afterward for the normal application's configuration.
    command: "npm run build && npm run start -- --hostname 0.0.0.0 --port 3200",
    url: `${appOrigin}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "ignore",
    env: {
      NEXT_PUBLIC_SUPABASE_URL: backend.apiOrigin,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: backend.publishableKey,
      APP_ORIGIN: appOrigin,
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
