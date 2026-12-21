import { expect, test } from '@playwright/test';
import { connecter, OFFRES, simuler } from './outils';

/** Pas d'acceptation sans entretien, et lettre de motivation écrite OU jointe en PDF. */
const candidature = (id: number, champs: Record<string, unknown> = {}) => ({
  id, offre_id: '101', user_id: String(id), status: 'vue', lettre_motivation: 'Je suis motivée par ce poste.', cv: 'cv.pdf', cv_est_fichier: true,
  created_at: '2026-12-20T08:00:00Z', updated_at: '2026-12-20T08:00:00Z', offre: { id: 101, titre: 'Assistant comptable' },
  user: { id, email: `candidat${id}@exemple.test`, profile: { prenom: `Awa${id}`, nom: 'Camara', type_profil: 'diplome' } },
  ...champs,
});

test.describe('Entreprise : accepter après l\'entretien', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('sans entretien : bouton verrouillé et raison affichée', async ({ page }) => {
    await simuler(page, { 'GET /api/candidature': [candidature(1)] });
    await page.goto('/entreprisedashboard/listecandidature');
    await expect(page.getByRole('button', { name: 'Accepter la candidature' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Accepter : possible après l\'entretien' }).click();
    await expect(page.getByText('Programmez d\'abord un entretien')).toBeVisible();
    await expect(page.locator('.dossier-pied').getByRole('button', { name: /Accepter/ })).toBeDisabled();
  });

  test('entretien à venir : la date est rappelée', async ({ page }) => {
    const demain = new Date(Date.now() + 86_400_000).toISOString();
    await simuler(page, { 'GET /api/candidature': [candidature(2, { status: 'entretien', date_entretien: demain, lieu_entretien: 'Kaloum' })] });
    await page.goto('/entreprisedashboard/listecandidature');
    await page.getByRole('button', { name: 'Accepter : possible après l\'entretien' }).click();
    await expect(page.getByText('Possible après l\'entretien du', { exact: false })).toBeVisible();
  });

  test('entretien passé : acceptation possible', async ({ page }) => {
    let corps: Record<string, unknown> | null = null;
    const hier = new Date(Date.now() - 86_400_000).toISOString();
    await simuler(page, {
      'GET /api/candidature': [candidature(3, { status: 'entretien', date_entretien: hier, lieu_entretien: 'Kaloum' })],
      'PUT /api/candidature/3/statut': (route) => {
        corps = route.request().postDataJSON();
        return { message: 'Candidature acceptée.', candidature: candidature(3, { status: 'acceptee' }) };
      },
    });
    await page.goto('/entreprisedashboard/listecandidature');
    await page.getByRole('button', { name: 'Accepter la candidature' }).click();
    await page.locator('.decision').getByRole('button', { name: 'Accepter' }).click();
    await expect.poll(() => corps).toMatchObject({ status: 'acceptee' });
  });

  test('lettre jointe : l\'entreprise l\'ouvre en PDF', async ({ page }) => {
    let telechargee = false;
    await simuler(page, {
      'GET /api/candidature': [candidature(4, { lettre_motivation: null, a_lettre_fichier: true })],
      'GET /api/candidature/4/lettre': () => { telechargee = true; return { statut: 200, corps: { ok: true } }; },
    });
    await page.goto('/entreprisedashboard/listecandidature');
    await page.getByRole('button', { name: 'Ouvrir le dossier du candidat' }).click();
    await page.getByRole('button', { name: 'Ouvrir la lettre (PDF)' }).click();
    await expect.poll(() => telechargee).toBe(true);
  });
});

test('candidat : joindre sa lettre en PDF au lieu de l\'écrire', async ({ page }) => {
  await connecter(page, 'etudiant');
  let corps: string | null = null;
  await simuler(page, {
    'GET /api/public/offres/102': OFFRES[1],
    'GET /api/profile': { a_un_cv: true },
    'POST /api/postuler': (route) => { corps = route.request().postData(); return { statut: 201, corps: { message: 'ok' } }; },
    'GET /api/candidature': [],
  });
  await page.goto('/dashboardetudiant/offres/102/postuler');
  await page.locator('label[for=lettre-joindre]').click();
  await expect(page.locator('#lettre')).toHaveCount(0);
  await page.getByRole('button', { name: /Envoyer ma candidature/ }).click();
  await expect(page.getByText('Joignez votre lettre de motivation au format PDF.')).toBeVisible();
  expect(corps).toBeNull();
  await page.locator('#fichier-lettre').setInputFiles({ name: 'ma-lettre.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 lettre') });
  await expect(page.getByText('ma-lettre.pdf')).toBeVisible();
  await page.getByRole('button', { name: /Envoyer ma candidature/ }).click();
  await expect.poll(() => corps).toContain('name="lettre"');
  expect(corps).not.toContain('name="lettre_motivation"');
});
