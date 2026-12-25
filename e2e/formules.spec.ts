import { expect, test } from '@playwright/test';
import { connecter, simuler, TARIFS } from './outils';

/** « Nos formules » : section de l'accueil et page publique /tarifs. */
test.describe('Nos formules', () => {
  test('accueil : 3 cartes, promesse candidats et lien vers /tarifs', async ({ page }) => {
    await simuler(page);
    await page.goto('/');
    const section = page.locator('#formules');
    await expect(section.getByRole('heading', { name: 'Nos formules' })).toBeVisible();
    await expect(section.getByText('Candidats : tout est gratuit. On ne paie jamais pour postuler.')).toBeVisible();
    await expect(section.locator('.carte-formule')).toHaveCount(3);
    await expect(section.locator('.carte-formule.sombre')).toContainText('300 000 GNF');
    await expect(section.getByRole('link', { name: 'Créer mon compte entreprise' }).first()).toHaveAttribute('href', '/pro/inscription');
    await section.getByRole('link', { name: 'Comparer les formules en détail' }).click();
    await expect(page).toHaveURL(/\/tarifs$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Nos formules' })).toBeVisible();
  });

  test('page /tarifs : comparaison, prix, moyens de paiement sans numéro', async ({ page }) => {
    await simuler(page);
    await page.goto('/tarifs');
    const tableau = page.getByRole('table');
    await expect(tableau.getByRole('columnheader', { name: 'Pass Entreprise' })).toBeVisible();
    await expect(tableau.getByRole('row', { name: /Membres invités/ })).toContainText('20');
    await expect(tableau.getByRole('row', { name: /Historique des activités/ })).toContainText('90 derniers jours');
    await expect(page.locator('.liste-prix').getByText('1 200 000 GNF')).toBeVisible();
    await expect(page.getByText('5 crédits', { exact: true })).toBeVisible();
    await expect(page.getByText('Payez par Orange Money', { exact: true })).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/\+?224\s?\d/);
    await page.getByText('Un pass donne-t-il une priorité sur les candidatures ?').click();
    await expect(page.getByText(/Il ne change jamais l'ordre/)).toBeVisible();
    await expect(page).toHaveTitle(/Nos formules et tarifs/);
  });

  test('sans prix fixé : avantages seulement, aucun montant', async ({ page }) => {
    await simuler(page, { 'GET /api/public/tarifs': { ...TARIFS, pass: [], packs: [] } });
    await page.goto('/tarifs');
    await expect(page.locator('.carte-formule')).toHaveCount(3);
    // Aucun prix de pass ni de pack (la carte Gratuit garde « 0 GNF »)
    await expect(page.locator('.prix-pass')).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText('000 GNF');
    await expect(page.getByRole('heading', { name: 'Prix' })).toHaveCount(0);
  });

  test('entreprise connectée : « Choisir ce pass » mène à l\'abonnement', async ({ page }) => {
    await connecter(page, 'entreprise');
    await simuler(page);
    await page.goto('/tarifs');
    const pro = page.locator('.carte-formule.sombre');
    await expect(pro.getByRole('link', { name: 'Choisir ce pass' })).toHaveAttribute('href', '/entreprisedashboard/abonnement');
    await expect(page.getByRole('link', { name: 'Créer mon compte entreprise' })).toHaveCount(0);
  });

  test('lien Tarifs dans l\'en-tête des pages publiques', async ({ page }) => {
    await simuler(page);
    await page.goto('/conditions');
    await page.locator('app-entete-publique').getByRole('link', { name: 'Tarifs' }).click();
    await expect(page).toHaveURL(/\/tarifs$/);
  });
});
