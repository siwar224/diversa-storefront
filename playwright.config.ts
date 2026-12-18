import { defineConfig } from "@playwright/test";

const previewMediaKey =
  process.env.PREVIEW_MEDIA_KEY ?? "test-preview-media-key-0123456789abcdef";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: "http://shop.localhost:3000",
    channel: process.env.PLAYWRIGHT_CHANNEL,
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node tests/fixtures/public-api.mjs",
      url: "http://127.0.0.1:4100/ready",
      env: {
        PREVIEW_MEDIA_KEY: previewMediaKey,
      },
    },
    {
      command: "pnpm start",
      url: "http://127.0.0.1:3000/",
      timeout: 120_000,
      env: {
        API_INTERNAL_URL: "http://127.0.0.1:4100",
        NEXT_PUBLIC_PREVIEW_MODE: "true",
        PREVIEW_MEDIA_KEY: previewMediaKey,
      },
    },
  ],
});
