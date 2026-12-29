import { expect, test } from '@playwright/test';
import { OFFRES, simuler } from './outils';

/** Un nouveau candidat qui crée son compte depuis une offre revient sur cette offre après le code reçu par email. */
const POSTULER = '/dashboardetudiant/offres/102/postuler';

test('l\'offre est gardée de la connexion à l\'inscription, et retour', async ({ page }) => {
  await simuler(page, {});
  await page.goto(`/connexion?returnUrl=${encodeURIComponent(POSTULER)}`);
  await expect(page.getByText('Connectez-vous avec votre compte candidat pour postuler à cette offre.')).toBeVisible();

  await page.getByRole('link', { name: /Créer mon compte candidat/ }).click();
  await expect(page).toHaveURL(/\/InscriptionEtudiant\?returnUrl=%2Fdashboardetudiant%2Foffres%2F102%2Fpostuler/);
  // « Déjà inscrit ? Se connecter » garde aussi l'offre
  await expect(page.getByRole('link', { name: 'Se connecter', exact: true })).toHaveAttribute('href', /returnUrl=%2Fdashboardetudiant%2Foffres%2F102%2Fpostuler/);
});

test('après l\'inscription : connexion, code email, puis formulaire de l\'offre', async ({ page }) => {
  await simuler(page, {
    'POST /api/login': {
      statut: 202,
      corps: { otp_requis: true, mode: 'email', challenge: 'defi-test', email_masque: 'aw***@exemple.test', expire_dans: 600, renvoi_dans: 60 },
    },
    'POST /api/login/otp/verifier': { access_token: 'jeton-test', token_type: 'bearer', expires_in: 3600, role: 'etudiant', email: 'awa@exemple.test' },
    'GET /api/public/offres/102': OFFRES[1],
    'GET /api/profile': { a_un_cv: false },
  });
  await page.goto(`/connexion?inscription=ok&email=awa%40exemple.test&returnUrl=${encodeURIComponent(POSTULER)}`);
  await expect(page.getByText('Compte créé ! Connectez-vous pour envoyer votre candidature.')).toBeVisible();
  await expect(page.locator('#email')).toHaveValue('awa@exemple.test');

  await page.locator('#userpassword').fill('MotDePasse123');
  await page.getByRole('button', { name: /Se connecter/ }).click();
  await expect(page).toHaveURL(/\/verification/);
  await page.locator('input[inputmode="numeric"]').first().click();
  await page.keyboard.type('123456');
  await expect(page).toHaveURL(new RegExp(POSTULER), { timeout: 10_000 });
  await expect(page.getByRole('heading', { name: 'Votre candidature' })).toBeVisible();
});

test('lien de retour venu d\'ailleurs : ignoré', async ({ page }) => {
  await simuler(page, {});
  await page.goto('/InscriptionEtudiant?returnUrl=https%3A%2F%2Fexemple.com');
  await expect(page.getByRole('link', { name: 'Se connecter', exact: true })).toHaveAttribute('href', '/connexion');
});
