import { expect, test } from '@playwright/test';
import { simuler } from './outils';

/** Inscription entreprise vérifiée : pays du siège, pièces jointes dès la création, puis validation par l'équipe. */
test.describe('Inscription entreprise', () => {
  test('la première étape exige le pays du siège', async ({ page }) => {
    await simuler(page);
    await page.goto('/pro/inscription');

    await page.getByRole('button', { name: /Continuer/ }).click();
    await expect(page.getByText('Indiquez le pays du siège.')).toBeVisible();

    await page.locator('#pays').selectOption('Sénégal');
    await expect(page.getByText('Indiquez le pays du siège.')).toHaveCount(0);
  });

  test('les quatre étapes remplies, les pièces jointes et la case cochée, le dossier part avec le compte', async ({ page }) => {
    let corps: string | null = null;
    await simuler(page, {
      'POST /api/register/entreprise': (route) => {
        corps = route.request().postData();
        return { statut: 201, corps: { otp_requis: true, challenge: 'defi-test', email_masque: 'rh***@atelier-test.example', expire_dans: 600, renvoi_dans: 60 } };
      },
      'POST /api/login/otp/verifier': {
        verification_entreprise: true, statut_entreprise: 'en_cours', role: 'entreprise',
        message: "Email vérifié. Votre compte est en cours de vérification : vous recevrez un email dès qu'il sera validé (sous 48 h).",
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

    // 3. Les pièces : obligatoires avant de continuer
    await expect(page.getByText('Photo de l\'atelier ou de la boutique')).toHaveCount(0);
    await page.getByRole('button', { name: /Continuer/ }).click();
    await expect(page.getByText('Joignez toutes les pièces demandées pour continuer.')).toBeVisible();
    const pdf = (nom: string) => ({ name: nom, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });
    await page.locator('#piece-rccm').setInputFiles(pdf('rccm.pdf'));
    await page.locator('#piece-nif').setInputFiles(pdf('nif.pdf'));
    await page.locator('#piece-identite').setInputFiles(pdf('identite.pdf'));
    await expect(page.getByText('identite.pdf')).toBeVisible();
    await page.getByRole('button', { name: /Continuer/ }).click();

    // 4. L'accès
    await page.locator('#email').fill('rh@atelier-test.example');
    await page.locator('#password').fill('Motdepasse-Test-2026');
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page.getByText('Cochez la case pour créer votre compte.')).toBeVisible();
    expect(corps).toBeNull();

    await page.getByRole('checkbox').check();
    await expect(page.getByText('Cochez la case pour créer votre compte.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect.poll(() => corps).toContain('name="documents[identite]"');
    expect(corps).toContain('name="nom_entreprise"');
    expect(corps).toContain('Atelier Numérique Test');
    expect(corps).not.toContain('name="documents[statuts]"');
    await expect(page).toHaveURL(/\/verification/);

    // Code reçu par email : le compte attend la validation, pas de connexion
    await page.locator('input[inputmode="numeric"]').first().click();
    await page.keyboard.type('123456');
    await expect(page.getByRole('heading', { name: 'Compte en cours de vérification' })).toBeVisible();
    await expect(page.getByText('Notre équipe vérifie vos pièces sous 48 h.')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('token_key'))).toBeNull();
  });

  test('une activité informelle joint sa pièce d\'identité et une photo du lieu', async ({ page }) => {
    await simuler(page);
    await page.goto('/pro/inscription');
    await page.locator('#forme').selectOption('informel');
    await expect(page.locator('#rccm')).toHaveCount(0);
    await page.locator('#nom').fill('Couture Fatou');
    await page.locator('#secteur').fill('Couture');
    await page.locator('#adresse').fill('Marché Madina');
    await page.locator('#pays').selectOption('Guinée');
    await page.locator('#ville').fill('Conakry');
    await page.locator('#contact').fill('+224 620 00 00 02');
    await page.getByRole('button', { name: /Continuer/ }).click();
    await page.locator('#prenom').fill('Fatou');
    await page.locator('#nomresp').fill('Bah');
    await page.locator('#fonction').fill('Couturière');
    await page.locator('#respemail').fill('fatou@couture.example');
    await page.locator('#resptel').fill('+224 620 00 00 03');
    await page.getByRole('button', { name: /Continuer/ }).click();
    await expect(page.getByText('Pièce d\'identité du responsable')).toBeVisible();
    await expect(page.getByText('Photo de l\'atelier ou de la boutique')).toBeVisible();
    await expect(page.getByText('Registre du commerce (RCCM ou équivalent)')).toHaveCount(0);
  });
});

/** Connexion d'une entreprise pas encore validée : information, pas une erreur. */
test('connexion d\'une entreprise en cours de vérification', async ({ page }) => {
  await simuler(page, {
    'POST /api/login': {
      statut: 403,
      corps: { error: "Votre compte est en cours de vérification. Vous recevrez un email dès qu'il sera validé (sous 48 h).", statut_entreprise: 'en_cours' },
    },
  });
  await page.goto('/pro/connexion');
  await page.locator('#email').fill('rh@atelier-test.example');
  await page.locator('#userpassword').fill('Motdepasse-Test-2026');
  await page.getByRole('button', { name: /Se connecter/ }).click();
  await expect(page.locator('.auth-alerte.info')).toContainText('en cours de vérification');
  await expect(page.locator('.auth-alerte.erreur')).toHaveCount(0);
});

/** Lien personnel « Compléter mon dossier » reçu par email, sans connexion. */
test.describe('Compléter le dossier par le lien reçu', () => {
  const JETON = 'Ab12'.repeat(12);
  const dossier = {
    entreprise: {
      id: 1, nom_entreprise: 'Atelier Numérique Test', forme_juridique: 'sarl', secteur_activite: 'Informatique', localisation: 'Conakry',
      pays: 'Guinée', adresse_siege: 'Rue KA-001', site_web: null, contact: '+224 620 00 00 00', rccm: 'GN.TCC.2026.B.00001', nif: '123456789',
      numero_agrement: null, resp_prenom: 'Awa', resp_nom: 'Camara', resp_fonction: 'RH', resp_email: 'rh@atelier-test.example',
      resp_telephone: '+224 620 00 00 01', resp_representant_legal: true, statut: 'a_completer', motif_decision: 'La pièce d\'identité est illisible.',
      decide_le: null, soumis_le: '2026-12-20T10:00:00Z', created_at: '2026-12-20T09:00:00Z',
    },
    compte: { email: 'rh@atelier-test.example', email_verifie: true, inscrit_le: '2026-12-20T09:00:00Z' },
    formes: {},
    pieces: [
      { type: 'identite', libelle: "Pièce d'identité du responsable", obligatoire: true, document: {
        id: 3, nom_original: 'identite.jpg', mime: 'image/jpeg', taille: 120000, statut: 'non_conforme', commentaire: 'Photo floue.', verifie_le: null, updated_at: '2026-12-20T10:00:00Z' } },
    ],
    champs_manquants: [], modifiable: true, historique: [],
  };

  test('le dossier s\'ouvre sans connexion et sans les données du compte', async ({ page }) => {
    await simuler(page, { [`GET /api/public/dossier/${JETON}`]: dossier });
    await page.goto(`/pro/completer/${JETON}`);
    await expect(page.getByText('Photo floue.')).toBeVisible();
    await expect(page.getByText('Une photo nette, bien éclairée, suffit.', { exact: false })).toBeVisible();
    await expect(page.locator('app-mes-donnees')).toHaveCount(0);
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
  });

  test('un lien expiré explique comment en recevoir un nouveau', async ({ page }) => {
    await simuler(page, {
      [`GET /api/public/dossier/${JETON}`]: {
        statut: 410,
        corps: { message: "Ce lien n'est plus valable. Connectez-vous avec votre email et votre mot de passe : un nouveau lien vous sera envoyé par email.", lien_expire: true },
      },
    });
    await page.goto(`/pro/completer/${JETON}`);
    await expect(page.getByText('un nouveau lien vous sera envoyé par email', { exact: false })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Se connecter' }).last()).toHaveAttribute('href', '/pro/connexion');
  });
});
