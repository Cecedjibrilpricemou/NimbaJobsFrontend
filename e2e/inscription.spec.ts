import { expect, test } from '@playwright/test';
import { simuler } from './outils';

/** Point 13 — inscription entreprise : le pays du siège est obligatoire (KYC). */
test.describe('Inscription entreprise', () => {
  test('la première étape exige le pays du siège', async ({ page }) => {
    await simuler(page);
    await page.goto('/pro/inscription');

    await page.getByRole('button', { name: /Continuer/ }).click();
    await expect(page.getByText('Indiquez le pays du siège.')).toBeVisible();

    await page.locator('#pays').selectOption('Sénégal');
    await expect(page.getByText('Indiquez le pays du siège.')).toHaveCount(0);
  });

  test('les trois étapes remplies et la case cochée, le compte est créé', async ({ page }) => {
    let envoi: Record<string, unknown> | null = null;
    await simuler(page, {
      'POST /api/register/entreprise': (route) => {
        envoi = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Compte créé.' } };
      },
    });
    await page.goto('/pro/inscription');

    // 1. L'entreprise
    await page.locator('#nom').fill('Atelier Numérique Test');
    await page.locator('#forme').selectOption('sarl');
    await page.locator('#secteur').fill('Informatique');
    await page.locator('#rccm').fill('GN.TCC.2026.B.00001');
    await page.locator('#nif').fill('123456789');
    await page.locator('#adresse').fill('Rue KA-001, Kaloum');
    await page.locator('#pays').selectOption('Guinée');
    await page.locator('#ville').fill('Conakry');
    await page.locator('#contact').fill('+224 620 00 00 00');
    await page.getByRole('button', { name: /Continuer/ }).click();

    // 2. Le responsable
    await page.locator('#prenom').fill('Awa');
    await page.locator('#nomresp').fill('Camara');
    await page.locator('#fonction').fill('Responsable RH');
    await page.locator('#respemail').fill('rh@atelier-test.example');
    await page.locator('#resptel').fill('+224 620 00 00 01');
    await page.getByRole('button', { name: /Continuer/ }).click();

    // 3. L'accès
    await page.locator('#email').fill('rh@atelier-test.example');
    await page.locator('#password').fill('Motdepasse-Test-2026');
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page.getByText('Cochez la case pour créer votre compte.')).toBeVisible();
    expect(envoi).toBeNull();

    await page.getByRole('checkbox').check();
    await expect(page.getByText('Cochez la case pour créer votre compte.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect.poll(() => envoi).toMatchObject({ nom_entreprise: 'Atelier Numérique Test', email: 'rh@atelier-test.example', cgu: true });
    await expect(page).toHaveURL(/\/pro\/connexion\?email=/);
  });
});
