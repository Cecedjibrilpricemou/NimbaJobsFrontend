import { defineConfig, devices } from '@playwright/test';

/**
 * Point 13 — tests navigateur (Playwright).
 * Le build de production est servi par e2e/serveur-statique.mjs ; l'API est
 * simulée dans chaque test (e2e/outils.ts). Lancement :
 *   npx ng build && npx playwright test
 *   npx playwright test --ui        (mode interactif)
 */
const PORT = 4300;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  workers: process.env['CI'] ? 2 : undefined,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 30_000,
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'fr-FR',
    timezoneId: 'Africa/Conakry',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'ordinateur', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /(accueil|connexion|menu-mobile|offres-candidat)\.spec\.ts/ },
  ],
  webServer: {
    command: `node e2e/serveur-statique.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 30_000,
  },
});
