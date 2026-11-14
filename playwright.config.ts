import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against a production build (`npm run build` first) with external services mocked:
 * map/elevation tiles are intercepted in the browser, Overpass and Photon point at tests/e2e/mock-services.mjs.
 * Requires DATABASE_URL to point at a disposable database.
 */
const PORT = Number(process.env.E2E_PORT || 3200);

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    acceptDownloads: true,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, testIgnore: /mobile\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
    // other engines, when their browsers are installed (`npx playwright install firefox webkit`): E2E_BROWSERS=all
    ...(process.env.E2E_BROWSERS === "all"
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"], viewport: { width: 1440, height: 900 } }, testIgnore: /mobile\.spec\.ts/ },
          { name: "webkit", use: { ...devices["Desktop Safari"], viewport: { width: 1440, height: 900 } }, testIgnore: /mobile\.spec\.ts/ },
          { name: "iphone", use: { ...devices["iPhone 14"] }, testMatch: /mobile\.spec\.ts/ },
        ]
      : []),
  ],
  webServer: [
    { command: "node tests/e2e/mock-services.mjs", port: 4010, reuseExistingServer: true },
    {
      command: `npx next start -p ${PORT}`,
      port: PORT,
      reuseExistingServer: true,
      env: {
        OVERPASS_URLS: "http://localhost:4010/api/interpreter",
        PHOTON_URL: "http://localhost:4010",
        NOMINATIM_URL: "http://localhost:4010/nominatim",
        WORLDCOVER_URL: "http://localhost:4010/worldcover/ESA_WorldCover_10m_2021_v200_{tile}_Map.tif",
        OPEN_METEO_ARCHIVE_URL: "http://localhost:4010/v1/archive",
        DATABASE_URL: process.env.DATABASE_URL ?? "",
        // generous limits for the many generates of a test run; the limiter has its own unit tests
        THROTTLE_SCALE: "50",
        MAIL_DRIVER: "outbox",
        MAIL_OUTBOX_DIR: ".scratch/e2e-outbox",
        // the leaked-password check calls an outside service; tests run offline
        PWNED_PASSWORDS: "off",
        // own map data: the manifest comes from the mock server (empty unless a test turns it on)
        GEODATA_URL: "http://localhost:4010/geodata",
        GEODATA_CACHE_SECONDS: "0",
        // object storage: a local S3-compatible server (e.g. `moto_server -p 5055`) when E2E_R2_ENDPOINT is set
        ...(process.env.E2E_R2_ENDPOINT
          ? {
              R2_ENDPOINT: process.env.E2E_R2_ENDPOINT, R2_BUCKET: process.env.E2E_R2_BUCKET ?? "ts-test",
              R2_ACCESS_KEY_ID: "test", R2_SECRET_ACCESS_KEY: "test",
              STORAGE_SINGLE_PUT_MAX: String(5 * 1024 * 1024), STORAGE_PART_SIZE: String(5 * 1024 * 1024),
            }
          : {}),
      },
    },
  ],
});
