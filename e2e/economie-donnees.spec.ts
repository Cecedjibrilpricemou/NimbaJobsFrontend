import { expect, Page, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 10 : mode « économie de données » et application installable (PWA légère). */
async function boutonEconomie(page: Page, isMobile: boolean) {
  if (isMobile) {
    const menu = page.getByRole('button', { name: /^(Menu)$/ });
    if ((await menu.getAttribute('aria-expanded')) !== 'true') await menu.click();
    return page.locator('#menu-mobile [data-test=economie-donnees]');
  }
  return page.locator('[data-test=economie-donnees]').first();
}

test.describe('Économie de données', () => {
  test('accueil : sans photos une fois activé, choix gardé après rechargement', async ({ page, isMobile, context }) => {
    await simuler(page);
    await page.goto('/');
    await expect(page.locator('.arches img')).toHaveCount(3);

    const bouton = await boutonEconomie(page, isMobile);
    await expect(bouton).toHaveAttribute('aria-pressed', 'false');
    await bouton.click();
    await expect(page.locator('.arches img')).toHaveCount(0);
    await expect(page.locator('.photo-carte')).toHaveCount(0);
    expect((await context.cookies()).find((c) => c.name === 'gs_economie')?.value).toBe('1');

    await page.reload();
    await expect(page.locator('#titre-principal')).toBeVisible();
    await expect(page.locator('.arches img')).toHaveCount(0);
    const encore = await boutonEconomie(page, isMobile);
    await expect(encore).toHaveAttribute('aria-pressed', 'true');
    await encore.click();
    await expect(page.locator('.arches img')).toHaveCount(3);
  });

  test('suit le réglage « économiseur de données » du téléphone', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }));
    await simuler(page);
    await page.goto('/connexion');
    await expect(page.locator('.auth-arche')).toHaveCount(0);
    await page.goto('/');
    await expect(page.locator('#titre-principal')).toBeVisible();
    await expect(page.locator('.arches img')).toHaveCount(0);
  });

  test('visio : caméra coupée au départ, avec une explication', async ({ page }) => {
    await connecter(page, 'etudiant');
    await page.addInitScript(() => localStorage.setItem('gs_economie', '1'));
    const dans = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
    await simuler(page, {
      'GET /api/candidature/7/visio': {
        candidature_id: 7, role: 'candidat', offre: { id: 101, titre: 'Assistant comptable' }, entreprise: 'Kaloum Services', candidat: null,
        telephone: null, date_entretien: dans(10), duree_entretien: 30, ouvre_le: dans(-5), ferme_le: dans(100), etat: 'ouverte', disponible: true,
      },
    });
    await page.goto('/visio/7');
    await expect(page.locator('[data-test=visio-economie]')).toContainText('la caméra est coupée au départ');
  });
});

test.describe('Application installable', () => {
  test('manifeste, service worker et page hors ligne livrés avec le site', async ({ page }) => {
    await simuler(page);
    await page.goto('/');
    await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href', '/manifest.webmanifest');
    const manifeste = await (await page.request.get('/manifest.webmanifest')).json();
    expect(manifeste).toMatchObject({ short_name: 'Nimba Jobs', start_url: '/', display: 'standalone' });
    for (const icone of manifeste.icons) expect((await page.request.get(icone.src)).status()).toBe(200);
    const sw = await page.request.get('/sw.js');
    expect(sw.status()).toBe(200);
    expect(await sw.text()).toContain("url.pathname.startsWith('/api/')");
    expect(await (await page.request.get('/hors-ligne.html')).text()).toContain('Pas de connexion');
  });
});
