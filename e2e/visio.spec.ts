import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 6.3 : entretien en visio « Sur NimbaJobs » (le serveur LiveKit n'est pas joint ici). */
const dans = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const candidature = (id: number, champs: Record<string, unknown> = {}) => ({
  id, offre_id: '101', user_id: String(id), status: 'vue', lettre_motivation: 'Je suis motivée par ce poste.', cv: 'cv.pdf', cv_est_fichier: true,
  created_at: '2026-12-20T08:00:00Z', updated_at: '2026-12-20T08:00:00Z',
  offre: { id: 101, titre: 'Assistant comptable', entreprise: { id: 1, nom_entreprise: 'Kaloum Services' } },
  user: { id, email: `candidat${id}@exemple.test`, profile: { prenom: `Awa${id}`, nom: 'Camara', type_profil: 'diplome' } },
  ...champs,
});
const infos = (etat: string, champs: Record<string, unknown> = {}) => ({
  candidature_id: 7, role: 'candidat', offre: { id: 101, titre: 'Assistant comptable' }, entreprise: 'Kaloum Services', candidat: null,
  telephone: null, date_entretien: dans(10), duree_entretien: 30, ouvre_le: dans(-5), ferme_le: dans(100), etat, disponible: true, ...champs,
});

test('entreprise : programmer un entretien en visio NimbaJobs', async ({ page }) => {
  await connecter(page, 'entreprise');
  let corps: Record<string, unknown> | null = null;
  await simuler(page, {
    'GET /api/candidature': [candidature(1)],
    'GET /api/entreprise/me/modeles-messages': { limite: 3, variables: ['prenom', 'offre', 'entreprise'], entreprise: 'Kaloum Services', modeles: [] },
    'PUT /api/candidature/1/statut': (route) => {
      corps = route.request().postDataJSON();
      return { message: 'ok', candidature: candidature(1, { status: 'entretien', date_entretien: dans(2880), mode_entretien: 'visio', duree_entretien: 30 }) };
    },
  });
  await page.goto('/entreprisedashboard/listecandidature');
  await page.getByRole('button', { name: 'Programmer un entretien' }).click();
  const date = new Date(Date.now() + 2 * 86_400_000);
  await page.locator('#date-entretien').fill(`${date.toISOString().slice(0, 10)}T10:00`);
  await page.locator('.choix-mode-option', { hasText: 'Visio NimbaJobs' }).click();
  await expect(page.locator('[data-test=info-visio]')).toContainText('sans enregistrement');
  await page.locator('.decision').getByRole('button', { name: 'Programmer' }).click();
  await expect.poll(() => corps).toMatchObject({ status: 'entretien', mode_entretien: 'visio' });
  expect(corps).not.toHaveProperty('lieu_entretien');
  expect(corps).not.toHaveProperty('lien_entretien');
});

test.describe('Candidat : salle de visio', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'etudiant');
  });

  test('lien « Rejoindre la visio » depuis ses candidatures', async ({ page }) => {
    await simuler(page, { 'GET /api/candidature': [candidature(7, { status: 'entretien', date_entretien: dans(60), mode_entretien: 'visio', duree_entretien: 30 })] });
    await page.goto('/dashboardetudiant/candidature');
    await expect(page.locator('[data-test=entretien-candidat]').getByRole('link', { name: 'Rejoindre la visio' })).toHaveAttribute('href', '/visio/7');
  });

  test('trop tôt : heure d\'ouverture et aucun enregistrement', async ({ page }) => {
    await simuler(page, { 'GET /api/candidature/7/visio': infos('trop_tot', { ouvre_le: dans(45) }) });
    await page.goto('/visio/7');
    await expect(page.locator('[data-test=trop-tot]')).toContainText('La salle ouvre à');
    await expect(page.locator('[data-test=sans-enregistrement]')).toBeVisible();
    await expect(page.locator('[data-test=preparation]')).toHaveCount(0);
  });

  test('salle ouverte : préparation, et message clair si la visio est indisponible', async ({ page }) => {
    await simuler(page, {
      'GET /api/candidature/7/visio': infos('ouverte'),
      'POST /api/candidature/7/visio/jeton': { statut: 503, corps: { message: 'La visio n\'est pas disponible pour le moment. Prévenez l\'autre personne par téléphone.' } },
    });
    await page.goto('/visio/7');
    await expect(page.getByRole('heading', { name: 'Entretien en visio' })).toBeVisible();
    await expect(page.locator('[data-test=preparation]')).toContainText('vérifiez votre micro');
    await page.locator('[data-test=rejoindre]').click();
    await expect(page.getByRole('alert')).toContainText('Prévenez l\'autre personne par téléphone');
    await expect(page.locator('[data-test=rejoindre]')).toBeEnabled();
  });

  test('entretien terminé : salle fermée', async ({ page }) => {
    await simuler(page, { 'GET /api/candidature/7/visio': infos('terminee') });
    await page.goto('/visio/7');
    await expect(page.getByText('Cet entretien est terminé : la salle est fermée.')).toBeVisible();
  });
});
