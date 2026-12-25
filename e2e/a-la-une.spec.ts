import { expect, test } from '@playwright/test';
import { connecter, OFFRES, simuler } from './outils';

/** Lot 3.2 premium : mise en avant « À la une » (2 crédits, 7 jours, 3 places sur le site). */
const UNE = { ...OFFRES[1], a_la_une: true, a_la_une_jusqu_au: '2027-01-01T10:00:00Z' };
const PLACES = { places_max: 3, places_prises: 1, prochaine_place_le: null, credits: 2, jours: 7, solde_credits: 5 };
const MES_OFFRES = [
  { ...OFFRES[0], candidatures_count: 0, moderation: 'publiee', candidatures_closes: false, a_la_une: false },
  { ...UNE, candidatures_count: 2, moderation: 'publiee', candidatures_closes: false },
];

test('accueil : l\'offre à la une passe en tête avec son badge', async ({ page }) => {
  await simuler(page, { 'GET /api/offre': [OFFRES[0], UNE] });
  await page.goto('/');
  const premiere = page.locator('.carte-offre').first();
  await expect(premiere).toContainText('Comptable junior');
  await expect(premiere.locator('.badge-une')).toHaveText('À la une');
  await expect(page.locator('.carte-offre').nth(1).locator('.badge-une')).toHaveCount(0);
});

test('page de l\'offre : badge « À la une »', async ({ page }) => {
  await simuler(page, { 'GET /api/public/offres/102': { ...UNE, reactivite: null } });
  await page.goto('/offres/102');
  await expect(page.locator('.bandeau .badge-une')).toHaveText('À la une');
});

test.describe('Mes offres', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('mettre une offre à la une après confirmation', async ({ page }) => {
    let envoye = false;
    await simuler(page, {
      'GET /api/entreprise/me/offres': MES_OFFRES,
      'GET /api/entreprise/me/a-la-une': () => (envoye ? { ...PLACES, places_prises: 2, solde_credits: 3 } : PLACES),
      'POST /api/entreprise/me/offres/101/a-la-une': () => {
        envoye = true;
        return { statut: 201, corps: { message: 'Votre offre est à la une jusqu\'au 01/01/2027.', offre: { ...OFFRES[0], a_la_une: true, a_la_une_jusqu_au: '2027-01-01T10:00:00Z' },
          places_prises: 2, prochaine_place_le: null, solde_credits: 3 } };
      },
    });
    await page.goto('/entreprisedashboard/offre');
    await expect(page.locator('[data-test=places-une]')).toContainText('1 / 3 places prises sur le site · 5 crédit(s)');
    // Déjà à la une : pas de bouton
    await expect(page.locator('tr', { hasText: 'Comptable junior' }).getByRole('button', { name: 'Mettre à la une (2 crédits)' })).toHaveCount(0);

    await page.locator('tr', { hasText: 'Stage développeur Angular' }).getByRole('button', { name: 'Mettre à la une (2 crédits)' }).click();
    await expect(page.getByText('2 crédits seront utilisés : il vous en restera 3.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Mettre à la une', exact: true }).click();
    await expect.poll(() => envoye).toBe(true);
    await expect(page.locator('tr', { hasText: 'Stage développeur Angular' }).locator('.badge-une')).toBeVisible();
    await expect(page.locator('[data-test=places-une]')).toContainText('2 / 3');
  });

  test('places pleines : bouton désactivé et date de la prochaine place', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/offres': MES_OFFRES,
      'GET /api/entreprise/me/a-la-une': { ...PLACES, places_prises: 3, prochaine_place_le: '2026-12-28T09:00:00Z' },
    });
    await page.goto('/entreprisedashboard/offre');
    await expect(page.locator('[data-test=places-une]')).toContainText('Places pleines, prochaine place libre le 28/12/2026');
    await expect(page.locator('tr', { hasText: 'Stage développeur Angular' }).getByRole('button', { name: 'Mettre à la une (2 crédits)' })).toBeDisabled();
  });

  test('pas assez de crédits : renvoi vers « Mon abonnement »', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/offres': MES_OFFRES,
      'GET /api/entreprise/me/a-la-une': { ...PLACES, solde_credits: 1 },
      'GET /api/entreprise/me/abonnement': {
        formule: 'gratuit', abonnement: null, prochain: null, credits: { solde: 1, lots: [] }, offres_ouvertes: 2, limite_gratuite: 3, demandes: [],
        tarifs: { pass: [], packs: [], devise: 'GNF', limite_gratuite: 3, validite_credits_mois: 12, paiement: { orange_money: null, mtn: null, titulaire: null } },
      },
    });
    await page.goto('/entreprisedashboard/offre');
    await page.locator('tr', { hasText: 'Stage développeur Angular' }).getByRole('button', { name: 'Mettre à la une (2 crédits)' }).click();
    await expect(page.getByText('Il faut 2 crédits pour mettre une offre à la une ; vous en avez 1.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Voir les crédits' }).click();
    await expect(page).toHaveURL(/\/entreprisedashboard\/abonnement$/);
  });
});

test('back-office : filtre « À la une » et retrait avec motif', async ({ page }) => {
  await connecter(page, 'admin');
  let corps: unknown;
  await simuler(page, {
    'GET /api/offre': [UNE, OFFRES[0]],
    'POST /api/admin/offres/102/retirer-une': (route) => { corps = route.request().postDataJSON(); return { message: 'Offre retirée de la une.' }; },
  });
  await page.goto('/admin/offre');
  await page.getByRole('tab', { name: /À la une/ }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.locator('tbody tr').getByRole('button', { name: 'Retirer de la une' }).click();
  await page.getByLabel(/Motif \(envoyé à l'entreprise\)/).fill('Titre trompeur');
  await page.getByRole('button', { name: 'Retirer de la une' }).last().click();
  await expect.poll(() => corps).toEqual({ motif: 'Titre trompeur' });
  await expect(page.locator('tbody tr')).toHaveCount(0);
});
