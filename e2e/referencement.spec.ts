import { expect, test } from '@playwright/test';
import { simuler } from './outils';

/** Référencement : pages de compte hors de Google, aperçu de partage, lien vers l'éditeur. */
test.describe('Référencement', () => {
  for (const [chemin, titre] of [
    ['/connexion', 'Connexion candidat'],
    ['/pro/connexion', 'Connexion entreprise'],
    ['/InscriptionEtudiant', 'Créer mon compte candidat'],
    ['/pro/inscription', 'Inscrire mon entreprise'],
    ['/mot-de-passe-oublie', 'Mot de passe oublié'],
  ] as const) {
    test(`${chemin} : son propre titre, jamais indexée`, async ({ page }) => {
      await simuler(page);
      await page.goto(chemin);
      await expect(page).toHaveTitle(`${titre} | EmploiStage`);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
      await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    });
  }

  test('accueil : aperçu de partage, éditeur et lien vers Pariso Tech', async ({ page }) => {
    await simuler(page);
    await page.goto('/');
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/assets\/partage\.jpg$/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index, follow');

    const organisation = JSON.parse(await page.locator('#ld-organisation').textContent() ?? '{}');
    expect(organisation).toMatchObject({ '@type': 'Organization', name: 'EmploiStage', parentOrganization: { name: 'Pariso Tech', url: 'https://pariso.tech/' } });

    await expect(page.locator('.copyright a[href="https://pariso.tech/"]')).toHaveText('Pariso Tech');

    const image = await page.request.get('/assets/partage.jpg');
    expect(image.headers()['content-type']).toContain('image/jpeg');
  });
});
