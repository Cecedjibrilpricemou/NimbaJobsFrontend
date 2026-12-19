import { expect, Page, test } from '@playwright/test';
import { BOURSE, OFFRES, PARAMETRES, simuler } from './outils';

/** Sur mobile, les boutons langue et thème sont dans le menu : on l'ouvre d'abord. */
async function bouton(page: Page, isMobile: boolean, nom: string) {
  if (isMobile) {
    const menu = page.getByRole('button', { name: /^(Menu)$/ });
    if ((await menu.getAttribute('aria-expanded')) !== 'true') await menu.click();
    return page.locator('#menu-mobile').getByRole('button', { name: nom });
  }
  return page.getByRole('button', { name: nom }).first();
}

/** Point 13 — page d'accueil : contenu, offres, filtres, langue et thème. */
test.describe('Accueil', () => {
  test('affiche les textes du site et les offres', async ({ page }) => {
    const inconnus = await simuler(page);
    await page.goto('/');

    await expect(page.locator('#titre-principal')).toContainText('Trouvez votre stage.');
    await expect(page.getByText('Stage développeur Angular').first()).toBeVisible();
    await expect(page.getByText('Comptable junior').first()).toBeVisible();
    expect(inconnus, `Appels API non simulés : ${inconnus.join(', ')}`).toEqual([]);
  });

  test('photos de l\'accueil : celles envoyées par l\'admin, sinon celles d\'origine', async ({ page }) => {
    await simuler(page, { 'GET /api/parametres': { ...PARAMETRES, photo_accueil_2: '/parametres/photos/accueil_2?v=1' } });
    await page.goto('/');

    const photos = page.locator('.arches img');
    await expect(photos).toHaveCount(3);
    await expect(photos.nth(0)).toHaveAttribute('src', '/assets/images/accueil/etudiante.webp');
    await expect(photos.nth(1)).toHaveAttribute('src', '/api/parametres/photos/accueil_2?v=1');
    await expect(photos.nth(2)).toHaveAttribute('src', '/assets/images/accueil/diplomee.webp');
    // Les photos d'origine sont bien livrées avec le site
    expect((await page.request.get('/assets/images/accueil/etudiante.webp')).status()).toBe(200);
  });

  test('filtre les offres par mot-clé', async ({ page }) => {
    await simuler(page);
    await page.goto('/');
    await page.locator('#stages').scrollIntoViewIfNeeded();

    const motCle = page.getByPlaceholder(/Angular, comptabilité/);
    await motCle.fill('comptab');
    await expect(page.getByText('Comptable junior').first()).toBeVisible();
    await expect(page.locator('#stages').getByText('Stage développeur Angular')).toHaveCount(0);
  });

  test('filtre les offres par expérience demandée', async ({ page }) => {
    await simuler(page);
    await page.goto('/');
    await page.locator('#stages').scrollIntoViewIfNeeded();

    await page.locator('#filtre-experience').selectOption('intermediaire');
    await expect(page.locator('#stages').getByText('Comptable junior')).toBeVisible();
    await expect(page.locator('#stages').getByText("2 à 5 ans d'expérience")).toBeVisible();
    await expect(page.locator('#stages').getByText('Stage développeur Angular')).toHaveCount(0);
  });

  test('offre d\'organisme : candidature sur son site', async ({ page }) => {
    const organisme = { ...OFFRES[1], id: 103, titre: 'Assistant de programme', entreprise_id: null, entreprise: null,
      organisme: 'Fondation Exemple', entreprise_nom: 'Fondation Exemple', lien_candidature: 'https://exemple.org/postuler' };
    await simuler(page, { 'GET /api/offre': [...OFFRES, organisme] });
    await page.goto('/');
    const carte = page.locator('#stages article').filter({ hasText: 'Assistant de programme' });
    await expect(carte.getByText('Fondation Exemple')).toBeVisible();
    await expect(carte.getByText('Candidature sur le site de l\'organisme')).toBeVisible();
    await expect(page.locator('#stages article').filter({ hasText: 'Comptable junior' }).getByText('Candidature sur le site de l\'organisme')).toHaveCount(0);
  });

  test('bourses : filtre, date limite et ce que couvre la bourse', async ({ page }) => {
    await simuler(page, { 'GET /api/offre': [...OFFRES, BOURSE] });
    await page.goto('/');
    await page.locator('#stages').scrollIntoViewIfNeeded();
    await page.locator('.types-offre').getByRole('button', { name: /Bourse/ }).click();
    const carte = page.locator('#stages article').filter({ hasText: 'Bourse de master en santé publique' });
    await expect(carte).toBeVisible();
    await expect(carte.getByText('Couvre : Frais de scolarité, Logement')).toBeVisible();
    await expect(carte.getByText(/Date limite : 15 févr\. 2027/)).toBeVisible();
    await expect(page.locator('#stages').getByText('Comptable junior')).toHaveCount(0);
  });

  test('passe en anglais puis revient en français', async ({ page, isMobile }) => {
    await simuler(page);
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Se connecter' }).first()).toBeAttached();

    await (await bouton(page, isMobile, 'Changer de langue')).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('link', { name: 'Sign in' }).first()).toBeAttached();

    await (await bouton(page, isMobile, 'Change language')).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  });

  test('mode sombre appliqué et conservé après rechargement', async ({ page, isMobile }) => {
    await simuler(page);
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'clair');

    await (await bouton(page, isMobile, 'Passer en mode sombre')).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'sombre');
    await expect(page.locator('html')).toHaveAttribute('data-bs-theme', 'dark');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'sombre');
  });

  test('page inconnue : 404', async ({ page }) => {
    await simuler(page);
    await page.goto('/cette-page-n-existe-pas');
    await expect(page.getByText('Page introuvable')).toBeVisible();
  });
});
