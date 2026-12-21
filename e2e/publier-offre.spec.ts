import { expect, Page, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Le bouton « Publier l'offre » envoie toujours l'offre, ou dit ce qu'il faut corriger. */
async function remplir(page: Page): Promise<void> {
  await page.getByLabel('Titre de l\'offre').fill('Assistant marketing');
  await page.locator('#pays').fill('guin');
  await page.keyboard.press('Enter');
  await page.locator('#location').fill('Conakry');
  await page.locator('#date_debut').fill('2027-01-10');
  await page.locator('#date_fin').fill('2027-03-10');
  await page.locator('#duree').fill('3 mois');
  await page.locator('#description').fill('Participer aux campagnes de communication et aux réseaux sociaux de l\'entreprise.');
}

test.describe('Publier une offre', () => {
  let envois: Record<string, unknown>[];

  test.beforeEach(async ({ page }) => {
    envois = [];
    await connecter(page, 'entreprise');
    await simuler(page, {
      'POST /api/offre': (route) => {
        envois.push(route.request().postDataJSON());
        return { statut: 201, corps: { message: 'Offre publiée.', offre: { id: 1 } } };
      },
    });
    await page.goto('/entreprisedashboard/ajoutoffre');
  });

  test('un lien commencé puis abandonné ne bloque pas la publication', async ({ page }) => {
    await remplir(page);
    await page.locator('label[for=remuneration-a_negocier]').click();
    await page.locator('label[for=candidature-lien]').click();
    await page.locator('#lien_candidature').fill('exemple.org');
    await page.locator('label[for=candidature-nimba]').click();
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect.poll(() => envois.length).toBe(1);
    expect(envois[0]['lien_candidature']).toBeNull();
  });

  test('« Montant » choisi puis type « Bourse » : la bourse est publiée', async ({ page }) => {
    await remplir(page);
    await page.locator('label[for=remuneration-montant]').click();
    await page.locator('label[for=type-bourse]').click();
    await page.locator('#pays').fill('cana');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect.poll(() => envois.length).toBe(1);
    expect(envois[0]['type']).toBe('bourse');
    expect(envois[0]).not.toHaveProperty('salaire');
  });

  test('formulaire incomplet : message et retour au champ à corriger', async ({ page }) => {
    await remplir(page);
    await page.locator('#description').fill('Trop court');
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect(page.getByText('Certains champs sont à corriger', { exact: false })).toBeVisible();
    await expect(page.locator('label[for=remuneration-montant]')).toBeInViewport();
    expect(envois).toHaveLength(0);
  });
});
