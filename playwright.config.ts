import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, workers: 4, timeout: 25000, expect: { timeout: 4000 }, reporter: 'list',
  use: { actionTimeout: 5000, baseURL: 'http://localhost:4173/', viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' },
  webServer: { command: 'npm run preview', url: 'http://localhost:4173/', reuseExistingServer: false },
})
