import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: process.env.LIFEOS_E2E_URL ?? 'http://127.0.0.1:5173',
    screenshot: 'only-on-failure',
    launchOptions: process.env.LIFEOS_BROWSER_PATH ? { executablePath: process.env.LIFEOS_BROWSER_PATH } : {},
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
  ],
})
