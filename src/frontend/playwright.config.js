import { defineConfig, devices } from "@playwright/test";

/**
 * Системні E2E-тести UI (ЛР-6).
 * Локально:   npm run test:e2e            (збирає й піднімає `vite preview` на :4173, бекенд — на :8000)
 * Продакшн:   $env:E2E_BASE_URL="https://gift-genius-wheat.vercel.app"; npm run test:e2e
 */
const baseURL = process.env.E2E_BASE_URL || "http://localhost:4173";
const isLocal = !process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: process.env.PW_CHROME_PATH ? { executablePath: process.env.PW_CHROME_PATH } : {},
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: isLocal
    ? { command: "npm run build && npm run preview -- --port 4173 --strictPort", url: baseURL, reuseExistingServer: true }
    : undefined,
});
