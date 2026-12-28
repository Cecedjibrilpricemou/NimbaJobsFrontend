import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** QR code factice (SVG) : le test vérifie qu'il s'affiche, pas qu'il se scanne. */
const QR = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>').toString('base64');
const CODES = Array.from({ length: 10 }, (_, i) => `ABCDE-FGH${String(i).padStart(2, '0')}`.slice(0, 11));

/** Application d'authentification des admins (Paramètres > Sécurité). */
test.describe('Application d’authentification des admins', () => {
  test('première connexion : QR code, code, puis codes de secours', async ({ page }) => {
    let codeEnvoye = '';
    await simuler(page, {
      'POST /api/login': {
        statut: 202,
        corps: { otp_requis: true, mode: 'application', configuration_requise: true, challenge: 'defi-test',
          email_masque: 'ad***@exemple.test', expire_dans: 600, renvoi_dans: 0 },
      },
      'POST /api/login/application/configurer': { qr: QR, cle: 'JBSW Y3DP EHPK 3PXP' },
      'POST /api/login/otp/verifier': (route) => {
        codeEnvoye = route.request().postDataJSON().code;
        return { access_token: 'jeton-test', token_type: 'bearer', expires_in: 3600, role: 'admin', email: 'admin@exemple.test', codes_secours: CODES };
      },
    });
    await page.goto('/back-office/connexion');
    await page.locator('#email').fill('admin@exemple.test');
    await page.locator('#userpassword').fill('MotDePasse123');
    await page.getByRole('button', { name: /Se connecter/ }).click();

    await expect(page).toHaveURL(/\/verification/);
    await expect(page.getByRole('heading', { name: 'Configurez votre application' })).toBeVisible();
    await expect(page.getByAltText('QR code à scanner avec votre application')).toBeVisible();
    await expect(page.getByText('Renvoyer un code')).toHaveCount(0);
    await page.getByText('Impossible de scanner ? Tapez cette clé').click();
    await expect(page.getByText('JBSW Y3DP EHPK 3PXP')).toBeVisible();

    await page.locator('input[inputmode="numeric"]').first().click();
    await page.keyboard.type('654321');
    expect(codeEnvoye).toBe('654321');

    // Codes de secours avant d'entrer
    await expect(page.getByRole('heading', { name: 'Gardez vos codes de secours' })).toBeVisible();
    await expect(page.locator('.codes-secours li')).toHaveCount(10);
    await page.getByRole('button', { name: /J’ai gardé mes codes, continuer/ }).click();
    await expect(page).toHaveURL(/\/admin/, { timeout: 10_000 });
  });

  test('téléphone perdu : connexion avec un code de secours', async ({ page }) => {
    let codeEnvoye = '';
    await simuler(page, {
      'POST /api/login': {
        statut: 202,
        corps: { otp_requis: true, mode: 'application', configuration_requise: false, challenge: 'defi-test',
          email_masque: 'ad***@exemple.test', expire_dans: 600, renvoi_dans: 0 },
      },
      'POST /api/login/otp/verifier': (route) => {
        codeEnvoye = route.request().postDataJSON().code;
        return { access_token: 'jeton-test', token_type: 'bearer', expires_in: 3600, role: 'admin', email: 'admin@exemple.test', codes_secours: null };
      },
    });
    await page.goto('/back-office/connexion');
    await page.locator('#email').fill('admin@exemple.test');
    await page.locator('#userpassword').fill('MotDePasse123');
    await page.getByRole('button', { name: /Se connecter/ }).click();

    await expect(page.getByRole('heading', { name: 'Code de votre application' })).toBeVisible();
    await page.getByRole('button', { name: /Utiliser un code de secours/ }).click();
    await page.getByLabel('Code de secours').fill('abcde-fghjk');
    await page.getByRole('button', { name: /Valider et me connecter/ }).click();
    await expect(page).toHaveURL(/\/admin/, { timeout: 10_000 });
    expect(codeEnvoye).toBe('abcde-fghjk');
  });

  test('paramètres : activer l’application (QR code puis code), les autres admins sont prévenus', async ({ page }) => {
    await connecter(page, 'admin');
    let corps: Record<string, unknown> = {};
    let exigee = false;
    await simuler(page, {
      'GET /api/admin/securite': () => ({
        application_exigee: exigee,
        moi: { application_configuree: exigee, codes_secours_restants: exigee ? 10 : 0 },
        admins: [{ id: 2, email: 'collegue@exemple.test', application_configuree: false, bloque: false }],
      }),
      'POST /api/admin/securite/mon-application': { qr: QR, cle: 'JBSW Y3DP EHPK 3PXP' },
      'PUT /api/admin/securite': (route) => {
        corps = route.request().postDataJSON();
        exigee = true;
        return { application_exigee: true, emails_envoyes: 1, codes_secours: CODES };
      },
    });
    await page.goto('/admin/parametre');
    await page.getByRole('tab', { name: /Sécurité/ }).click();
    await expect(page.getByText('Code par email (application non exigée)')).toBeVisible();
    await expect(page.getByText('collegue@exemple.test')).toBeVisible();

    await page.getByRole('button', { name: 'Activer' }).click();
    await page.locator('#securite-mdp').fill('MotDePasse123');
    await page.getByRole('button', { name: 'Afficher le QR code' }).click();
    await expect(page.getByAltText('QR code à scanner avec votre application')).toBeVisible();
    await page.locator('#securite-code').fill('123456');
    await page.getByRole('button', { name: 'Confirmer' }).click();

    expect(corps).toMatchObject({ application_exigee: true, mot_de_passe: 'MotDePasse123', code: '123456' });
    await expect(page.getByText(/Application exigée\. 1 administrateur prévenu par email\./)).toBeVisible();
    await expect(page.getByText('Vos codes de secours')).toBeVisible();
    await expect(page.getByText('Application exigée pour tous les administrateurs')).toBeVisible();
    await expect(page.getByText('Scannera le QR code à sa prochaine connexion')).toBeVisible();
  });

  test('paramètres : mauvais code, message affiché sans quitter la page', async ({ page }) => {
    await connecter(page, 'admin');
    await simuler(page, {
      'GET /api/admin/securite': {
        application_exigee: true, moi: { application_configuree: true, codes_secours_restants: 8 },
        admins: [{ id: 2, email: 'collegue@exemple.test', application_configuree: true, bloque: false }],
      },
      'POST /api/admin/securite/admins/2/reinitialiser': {
        statut: 422, corps: { error: 'Code incorrect ou déjà utilisé.', errors: { confirmation: ['Code incorrect ou déjà utilisé.'] } },
      },
    });
    await page.goto('/admin/parametre');
    await page.getByRole('tab', { name: /Sécurité/ }).click();
    await expect(page.getByText('8 code(s) de secours restant(s).', { exact: false })).toBeVisible();

    await page.getByRole('button', { name: 'Remettre à zéro' }).click();
    await page.locator('#securite-mdp').fill('MotDePasse123');
    await page.locator('#securite-code').fill('000000');
    await page.getByRole('button', { name: 'Confirmer' }).click();
    await expect(page.getByText('Code incorrect ou déjà utilisé.')).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/parametre/);
  });
});
