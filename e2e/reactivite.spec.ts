import { expect, test } from '@playwright/test';
import { connecter, OFFRES, simuler } from './outils';

/** Lot 2.2 premium : réactivité des entreprises (taux, délai, badge « Répond à ses candidats »). */
const BONNE = { taux: 92, delai_jours: 4.2, candidatures: 25, badge: true, ne_repond_pas: false };
const MAUVAISE = { taux: 30, delai_jours: 15, candidatures: 10, badge: false, ne_repond_pas: true };

test('page de l\'entreprise : badge et taux de réponse', async ({ page }) => {
  await simuler(page, {
    'GET /api/public/entreprises/7': { entreprise: { ...OFFRES[0].entreprise, created_at: '2026-01-10T08:00:00Z' }, offres: OFFRES, reactivite: BONNE },
  });
  await page.goto('/entreprises/7');
  await expect(page.getByText('Répond à ses candidats')).toBeVisible();
  await expect(page.getByText('Répond à 92 % des candidatures, en 4 jours en moyenne')).toBeVisible();
});

test('page de l\'offre : taux de réponse sans badge, et rien sous 5 candidatures', async ({ page }) => {
  await simuler(page, {
    'GET /api/public/offres/101': { ...OFFRES[0], reactivite: { ...MAUVAISE, delai_jours: 0.4 } },
    'GET /api/public/offres/102': { ...OFFRES[1], reactivite: null },
  });
  await page.goto('/offres/101');
  await expect(page.getByText('Répond à 30 % des candidatures, en moins d\'un jour en moyenne')).toBeVisible();
  await expect(page.getByText('Répond à ses candidats')).toHaveCount(0);

  await page.goto('/offres/102');
  await expect(page.locator('.carte-entreprise')).toBeVisible();
  await expect(page.getByText(/Répond à/)).toHaveCount(0);
});

test.describe('Tableau de bord entreprise', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  const detail = (score: unknown, comptees = 25) => ({ score, candidatures_comptees: comptees, minimum: 5, badge_taux: 80, badge_jours: 10, mois: 6 });

  test('score, et seuil du badge quand il manque', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/offres': [],
      'GET /api/candidature': [],
      'GET /api/entreprise/me/reactivite': detail(MAUVAISE),
    });
    await page.goto('/entreprisedashboard/dashboard');
    await expect(page.getByRole('heading', { name: 'Votre réactivité' })).toBeVisible();
    await expect(page.getByText('Répond à 30 % des candidatures, en 15 jours en moyenne')).toBeVisible();
    await expect(page.getByText('au moins 80 % de réponses, en 10 jours au plus', { exact: false })).toBeVisible();
  });

  test('moins de 5 candidatures : combien il en manque', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/offres': [],
      'GET /api/candidature': [],
      'GET /api/entreprise/me/reactivite': detail(null, 2),
    });
    await page.goto('/entreprisedashboard/dashboard');
    await expect(page.getByText('Votre taux de réponse s\'affichera à partir de 5 candidatures (2 pour le moment).')).toBeVisible();
  });
});

test('back-office : colonne Réactivité et filtre « Ne répond pas »', async ({ page }) => {
  await connecter(page, 'admin');
  const compte = (id: string, nom: string, reactivite: unknown) => ({
    id, email: `${id}@exemple.test`, role: 'entreprise', created_at: '2026-12-01T08:00:00Z', reactivite,
    entreprise: { id, user_id: id, nom_entreprise: nom, contact: '+224 620 00 00 00', secteur_activite: 'Informatique', statut: 'valider' },
  });
  await simuler(page, {
    'GET /api/entrepriseliste': { status: 'success', liste_des_entreprises: [
      compte('1', 'Rapide SARL', BONNE), compte('2', 'Silence SARL', MAUVAISE), compte('3', 'Nouvelle SARL', null),
    ] },
  });
  await page.goto('/admin/listeentreprise');
  await expect(page.getByRole('columnheader', { name: 'Réactivité' })).toBeVisible();
  await expect(page.locator('tr', { hasText: 'Rapide SARL' })).toContainText('92 %');

  await page.getByRole('tab', { name: /Ne répond pas/ }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Silence SARL');
});
