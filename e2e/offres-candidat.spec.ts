import { expect, test } from '@playwright/test';
import { BOURSE, connecter, OFFRES, simuler } from './outils';

/** Espace candidat : trouver une offre, la lire et postuler sans quitter l'espace. */
const CANDIDATURES = [{
  id: 1, offre_id: '101', user_id: '1', status: 'en_attente', lettre_motivation: 'Lettre', cv: 'cv.pdf',
  created_at: '2026-12-02T08:00:00Z', updated_at: '2026-12-02T08:00:00Z', offre: { id: 101, titre: OFFRES[0].titre },
}];
const API = {
  'GET /api/offre': [...OFFRES, BOURSE],
  'GET /api/candidature': CANDIDATURES,
  'GET /api/public/offres/101': OFFRES[0],
  'GET /api/public/offres/102': OFFRES[1],
  'GET /api/public/offres/104': BOURSE,
};

test.describe('Offres dans l\'espace candidat', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'etudiant');
  });

  test('le menu mène à la liste des offres de l\'espace, avec « Déjà postulé »', async ({ page }) => {
    await simuler(page, API);
    await page.goto('/dashboardetudiant/candidature');
    // Sur téléphone, le menu s'ouvre d'abord avec le bouton de la barre du haut
    if ((page.viewportSize()?.width ?? 1280) < 992) await page.locator('.btn-menu').click();
    await page.locator('#menu-espace').getByRole('link', { name: 'Trouver une offre' }).click();
    await expect(page).toHaveURL(/\/dashboardetudiant\/offres$/);
    await expect(page.getByRole('heading', { name: 'Trouver une offre' })).toBeVisible();

    const carte = page.locator('article.carte-offre', { hasText: OFFRES[0].titre });
    await expect(carte.getByText('Déjà postulé')).toBeVisible();
    await expect(page.locator('article.carte-offre', { hasText: OFFRES[1].titre }).getByText('Déjà postulé')).toHaveCount(0);
    await expect(carte.getByRole('link', { name: OFFRES[0].titre })).toHaveAttribute('href', '/dashboardetudiant/offres/101');
  });

  test('les filtres sont gardés au retour d\'une offre', async ({ page }) => {
    await simuler(page, API);
    await page.goto('/dashboardetudiant/offres');
    await page.locator('.types-offre').getByRole('button', { name: /Bourse/ }).click();
    await expect(page.locator('article.carte-offre')).toHaveCount(1);

    await page.getByRole('link', { name: BOURSE.titre }).click();
    await expect(page).toHaveURL(/\/dashboardetudiant\/offres\/104$/);
    // Bourse relayée pour un organisme : candidature sur son site
    await expect(page.getByRole('link', { name: /Postuler sur le site de l'organisme/ })).toHaveAttribute('href', BOURSE.lien_candidature);

    await page.getByRole('link', { name: 'Retour aux offres' }).click();
    await expect(page).toHaveURL(/\/dashboardetudiant\/offres$/);
    await expect(page.locator('.types-offre button.actif')).toContainText('Bourse');
    await expect(page.locator('article.carte-offre')).toHaveCount(1);
  });

  test('offre déjà postulée : « Voir ma candidature » à la place de « Postuler »', async ({ page }) => {
    await simuler(page, API);
    await page.goto('/dashboardetudiant/offres/101');
    await expect(page.locator('app-entete-publique')).toHaveCount(0);
    await expect(page.getByText('Vous avez déjà postulé à cette offre')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Voir ma candidature' })).toHaveAttribute('href', '/dashboardetudiant/candidature');
    await expect(page.locator('aside a[href$="/postuler"]')).toHaveCount(0);
  });

  test('postuler reste dans l\'espace', async ({ page }) => {
    await simuler(page, API);
    await page.goto('/dashboardetudiant/offres/102');
    await page.locator('aside a[href="/dashboardetudiant/offres/102/postuler"]').click();
    await expect(page).toHaveURL(/\/dashboardetudiant\/offres\/102\/postuler$/);
    await expect(page.locator('#menu-espace')).toBeAttached();
    await expect(page.locator('app-entete-publique')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Votre candidature' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Retour à l\'offre' })).toHaveAttribute('href', '/dashboardetudiant/offres/102');
  });

  test('postuler avec un nouveau CV : envoi suivi puis retour aux candidatures', async ({ page }) => {
    let corps: string | null = null;
    await simuler(page, {
      ...API,
      'GET /api/profile': { a_un_cv: false },
      'POST /api/postuler': (route) => {
        corps = route.request().postData();
        return { statut: 201, corps: { message: 'Candidature envoyée.' } };
      },
    });
    await page.goto('/dashboardetudiant/offres/102/postuler');
    await page.locator('#lettre').fill('Je suis motivée par ce poste et disponible tout de suite.');
    await page.locator('input[type="file"]').setInputFiles({ name: 'mon-cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 cv') });
    await page.getByRole('button', { name: /Envoyer ma candidature/ }).click();
    await expect.poll(() => corps).toContain('name="cv"');
    await expect(page).toHaveURL(/\/dashboardetudiant\/candidature/);
  });

  test('« Découvrir les offres » ne renvoie plus vers l\'accueil', async ({ page }) => {
    await simuler(page, { ...API, 'GET /api/candidature': [] });
    await page.goto('/dashboardetudiant/candidature');
    await expect(page.getByRole('link', { name: 'Découvrir les offres' })).toHaveAttribute('href', '/dashboardetudiant/offres');
  });
});
