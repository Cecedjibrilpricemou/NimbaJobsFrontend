import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 6.2 : entretien sur place, par téléphone ou en ligne, agenda et réponse de la personne candidate. */
const demain = () => new Date(Date.now() + 86_400_000).toISOString();
const candidature = (id: number, champs: Record<string, unknown> = {}) => ({
  id, offre_id: '101', user_id: String(id), status: 'vue', lettre_motivation: 'Je suis motivée par ce poste.', cv: 'cv.pdf', cv_est_fichier: true,
  created_at: '2026-12-20T08:00:00Z', updated_at: '2026-12-20T08:00:00Z',
  offre: { id: 101, titre: 'Assistant comptable', entreprise: { id: 1, nom_entreprise: 'Kaloum Services' } },
  user: { id, email: `candidat${id}@exemple.test`, profile: { prenom: `Awa${id}`, nom: 'Camara', type_profil: 'diplome' } },
  ...champs,
});

test.describe('Entreprise : programmer un entretien', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('en ligne : lien https obligatoire, durée envoyée', async ({ page }) => {
    let corps: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/candidature': [candidature(1)],
      'GET /api/entreprise/me/modeles-messages': { limite: 3, variables: ['prenom', 'offre', 'entreprise'], entreprise: 'Kaloum Services', modeles: [] },
      'PUT /api/candidature/1/statut': (route) => {
        corps = route.request().postDataJSON();
        return { message: 'ok', candidature: candidature(1, { status: 'entretien', date_entretien: demain(), mode_entretien: 'lien',
          lien_entretien: 'https://meet.google.com/abc-defg-hij', duree_entretien: 45 }) };
      },
    });
    await page.goto('/entreprisedashboard/listecandidature');
    await page.getByRole('button', { name: 'Programmer un entretien' }).click();
    const date = new Date(Date.now() + 2 * 86_400_000);
    await page.locator('#date-entretien').fill(`${date.toISOString().slice(0, 10)}T10:00`);
    await page.locator('#duree-entretien').selectOption({ label: '45 minutes' });
    await page.locator('.choix-mode-option', { hasText: 'En ligne' }).click();
    await page.locator('#lien-entretien').fill('http://meet.google.com/abc');
    await expect(page.locator('[data-test=erreur-lieu]')).toHaveText('Le lien doit commencer par https://');
    await expect(page.locator('.decision').getByRole('button', { name: 'Programmer' })).toBeDisabled();
    await page.locator('#lien-entretien').fill('https://meet.google.com/abc-defg-hij');
    await page.locator('.decision').getByRole('button', { name: 'Programmer' }).click();
    await expect.poll(() => corps).toMatchObject({ status: 'entretien', mode_entretien: 'lien', duree_entretien: 45,
      lien_entretien: 'https://meet.google.com/abc-defg-hij' });
    expect(corps).not.toHaveProperty('lieu_entretien');
  });

  test('par téléphone : numéro vérifié', async ({ page }) => {
    await simuler(page, {
      'GET /api/candidature': [candidature(2)],
      'GET /api/entreprise/me/modeles-messages': { limite: 3, variables: ['prenom', 'offre', 'entreprise'], entreprise: 'Kaloum Services', modeles: [] },
    });
    await page.goto('/entreprisedashboard/listecandidature');
    await page.getByRole('button', { name: 'Programmer un entretien' }).click();
    await page.locator('.choix-mode-option', { hasText: 'Par téléphone' }).click();
    await page.locator('#tel-entretien').fill('abc');
    await expect(page.locator('[data-test=erreur-lieu]')).toHaveText('Le numéro de téléphone n\'est pas valide.');
    await page.locator('#tel-entretien').fill('+224 620 00 00 00');
    await expect(page.locator('[data-test=erreur-lieu]')).toHaveCount(0);
  });

  test('réponse de la personne candidate visible et agenda', async ({ page }) => {
    let ics = false;
    await simuler(page, {
      'GET /api/candidature': [candidature(3, { status: 'entretien', date_entretien: demain(), mode_entretien: 'sur_place',
        lieu_entretien: 'Kaloum', duree_entretien: 30, entretien_reponse: 'autre_creneau',
        entretien_reponse_le: '2026-12-24T10:00:00Z', entretien_reponse_message: 'Mardi après 14 h' })],
      'GET /api/candidature/3/notes': { notes: [] },
      'GET /api/candidature/3/entretien.ics': () => { ics = true; return { statut: 200, corps: { ok: true } }; },
    });
    await page.goto('/entreprisedashboard/listecandidature');
    await expect(page.locator('[data-test=reponse-entretien]').first()).toHaveText(/Autre créneau demandé/);
    await page.getByRole('button', { name: 'Ouvrir le dossier du candidat' }).click();
    await expect(page.locator('[data-test=reponse-dossier]')).toContainText('Mardi après 14 h');
    await page.locator('[data-test=encart-entretien]').getByRole('button', { name: 'Ajouter à mon agenda' }).click();
    await expect.poll(() => ics).toBe(true);
  });
});

test.describe('Candidat : répondre à l\'entretien', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'etudiant');
  });

  test('en ligne : rejoindre, confirmer', async ({ page }) => {
    let corps: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/candidature': [candidature(4, { status: 'entretien', date_entretien: demain(), mode_entretien: 'lien',
        lien_entretien: 'https://meet.google.com/abc-defg-hij', duree_entretien: 45 })],
      'PUT /api/candidature/4/entretien/reponse': (route) => {
        corps = route.request().postDataJSON();
        return { message: 'Merci, l\'entreprise est prévenue.', candidature: { id: 4, status: 'entretien', entretien_reponse: 'confirme',
          entretien_reponse_le: '2026-12-25T10:00:00Z', entretien_reponse_message: null } };
      },
    });
    await page.goto('/dashboardetudiant/candidature');
    const encart = page.locator('[data-test=entretien-candidat]');
    await expect(encart).toContainText('45 minutes');
    await expect(encart.getByRole('link', { name: 'Rejoindre la réunion' })).toHaveAttribute('href', 'https://meet.google.com/abc-defg-hij');
    await encart.getByRole('button', { name: 'Je confirme' }).click();
    await expect.poll(() => corps).toMatchObject({ reponse: 'confirme' });
    await expect(page.locator('[data-test=reponse-candidat]')).toHaveText(/Vous avez confirmé votre présence/);
    await expect(encart.getByRole('button', { name: 'Je confirme' })).toHaveCount(0);
  });

  test('proposer un autre créneau : message obligatoire', async ({ page }) => {
    let corps: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/candidature': [candidature(5, { status: 'entretien', date_entretien: demain(), mode_entretien: 'telephone',
        lieu_entretien: '+224 620 00 00 00' })],
      'PUT /api/candidature/5/entretien/reponse': (route) => {
        corps = route.request().postDataJSON();
        return { message: 'Votre proposition est envoyée.', candidature: { id: 5, status: 'entretien', entretien_reponse: 'autre_creneau',
          entretien_reponse_le: '2026-12-25T10:00:00Z', entretien_reponse_message: 'Mardi après 14 h' } };
      },
    });
    await page.goto('/dashboardetudiant/candidature');
    const encart = page.locator('[data-test=entretien-candidat]');
    await expect(encart.getByRole('link', { name: '+224 620 00 00 00' })).toHaveAttribute('href', 'tel:+224620000000');
    await encart.getByRole('button', { name: 'Proposer un autre créneau' }).click();
    const envoyer = encart.getByRole('button', { name: 'Envoyer à l\'entreprise' });
    await expect(envoyer).toBeDisabled();
    await encart.getByLabel(/Vos disponibilités/).fill('Mardi après 14 h');
    await envoyer.click();
    await expect.poll(() => corps).toMatchObject({ reponse: 'autre_creneau', message: 'Mardi après 14 h' });
    await expect(page.locator('[data-test=reponse-candidat]')).toHaveText(/autre créneau/);
  });
});
