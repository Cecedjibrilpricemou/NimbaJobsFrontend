import { expect, test } from '@playwright/test';
import { connecter, OFFRES, simuler } from './outils';

/** Lettre de motivation type enregistrée dans le profil, reprise en un clic à la candidature. */
test.beforeEach(async ({ page }) => {
  await connecter(page, 'etudiant');
});

const PDF = { name: 'ma-lettre.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 lettre') };

test('profil : enregistrer, voir et retirer sa lettre', async ({ page }) => {
  let envoye: string | null = null;
  let retiree = false;
  await simuler(page, {
    'GET /api/profile': { type_profil: 'etudiant', prenom: 'Awa', nom: 'Diallo', a_un_cv: true, a_une_lettre: false },
    'GET /api/experiences-verifiees': { experiences: [] },
    'POST /api/profile/lettre': (route) => { envoye = route.request().postData(); return { message: 'Lettre enregistrée dans votre profil.', profile: {} }; },
    'DELETE /api/profile/lettre': () => { retiree = true; return { message: 'Lettre retirée de votre profil.' }; },
  });
  await page.goto('/dashboardetudiant/profil');
  const bloc = page.locator('[data-test=bloc-lettre]');
  await expect(bloc).toContainText('Enregistrez une lettre type');

  // Pas un PDF : refusé avant l'envoi
  await bloc.getByLabel('Choisir ma lettre de motivation (PDF)').setInputFiles({ name: 'lettre.docx', mimeType: 'application/msword', buffer: Buffer.from('x') });
  await expect(bloc).toContainText('La lettre de motivation doit être un fichier PDF.');
  expect(envoye).toBeNull();

  await bloc.getByLabel('Choisir ma lettre de motivation (PDF)').setInputFiles(PDF);
  await expect.poll(() => envoye).toContain('name="lettre"');
  await expect(bloc).toContainText('Lettre enregistrée. Vous pouvez la joindre en un clic');
  await expect(bloc.getByRole('button', { name: 'Voir' })).toBeVisible();

  await bloc.getByRole('button', { name: 'Retirer la lettre' }).click();
  await expect.poll(() => retiree).toBe(true);
  await expect(bloc).toContainText('Enregistrez une lettre type');
});

test('candidature : la lettre du profil est proposée d\'office', async ({ page }) => {
  let corps: string | null = null;
  await simuler(page, {
    'GET /api/public/offres/102': OFFRES[1],
    'GET /api/profile': { a_un_cv: true, a_une_lettre: true },
    'POST /api/postuler': (route) => { corps = route.request().postData(); return { statut: 201, corps: { message: 'ok' } }; },
    'GET /api/candidature': [],
  });
  await page.goto('/dashboardetudiant/offres/102/postuler');
  await expect(page.locator('#lettre-profil')).toBeChecked();
  await expect(page.locator('[data-test=lettre-profil]')).toContainText('Lettre de votre profil');
  await expect(page.locator('#lettre')).toHaveCount(0);

  await page.getByRole('button', { name: /Envoyer ma candidature/ }).click();
  await expect.poll(() => corps).toContain('name="lettre_profil"');
  expect(corps).not.toContain('name="lettre_motivation"');
  expect(corps).not.toContain('filename=');
});

test('candidature : écrire une autre lettre malgré la lettre enregistrée', async ({ page }) => {
  let corps: string | null = null;
  await simuler(page, {
    'GET /api/public/offres/102': OFFRES[1],
    'GET /api/profile': { a_un_cv: true, a_une_lettre: true },
    'POST /api/postuler': (route) => { corps = route.request().postData(); return { statut: 201, corps: { message: 'ok' } }; },
    'GET /api/candidature': [],
  });
  await page.goto('/dashboardetudiant/offres/102/postuler');
  await page.locator('label[for=lettre-ecrire]').click();
  await page.locator('#lettre').fill('Je suis très motivée par cette offre de stage en comptabilité.');
  await page.getByRole('button', { name: /Envoyer ma candidature/ }).click();
  await expect.poll(() => corps).toContain('name="lettre_motivation"');
  expect(corps).not.toContain('name="lettre_profil"');
});

test('candidature sans lettre enregistrée : pas de choix « Ma lettre enregistrée »', async ({ page }) => {
  await simuler(page, {
    'GET /api/public/offres/102': OFFRES[1],
    'GET /api/profile': { a_un_cv: true },
  });
  await page.goto('/dashboardetudiant/offres/102/postuler');
  await expect(page.locator('#lettre-ecrire')).toBeChecked();
  await expect(page.locator('#lettre-profil')).toHaveCount(0);
});
