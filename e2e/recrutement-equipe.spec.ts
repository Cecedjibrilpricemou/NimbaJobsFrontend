import { expect, test } from '@playwright/test';
import { connecter, OFFRES, simuler } from './outils';

/** Lot 6.1 : vue Tableau, notes internes, modèles de messages et CV anonyme. */
const candidature = (id: number, champs: Record<string, unknown> = {}) => ({
  id: String(id), offre_id: '101', user_id: String(id), status: 'vue', lettre_motivation: 'Je suis motivée par ce poste.', cv: 'cv.pdf', cv_est_fichier: true,
  created_at: '2026-12-20T08:00:00Z', updated_at: '2026-12-20T08:00:00Z',
  user: { id, email: `candidat${id}@exemple.test`, profile: { prenom: `Awa${id}`, nom: 'Camara', type_profil: 'diplome', competences: ['Excel'] } },
  ...champs,
});
const anonyme = candidature(9, {
  anonyme: true, libelle_anonyme: 'Candidature n°9', lettre_motivation: undefined, cv: undefined, cv_est_fichier: undefined,
  user: { id: 9, profile: { type_profil: 'diplome', competences: ['Comptabilité'] } },
});
const pageOffre = (candidatures: unknown[]) => ({
  'GET /api/afficher/offre/101': { message: 'ok', offre: OFFRES[0] },
  'GET /api/offrescandidature/101': { offre: OFFRES[0].titre, offre_id: 101, cv_anonyme: false, type: 'stage', candidatures },
});

test.describe('Recrutement en équipe', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('vue Tableau : colonnes par statut, déplacer ouvre la même décision', async ({ page }) => {
    await simuler(page, pageOffre([candidature(1), candidature(2, { status: 'en_attente' }), candidature(3, { status: 'refusee' })]));
    await page.goto('/entreprisedashboard/afficher/101');
    await page.getByRole('button', { name: 'Tableau' }).click();
    const kanban = page.locator('[data-test=kanban]');
    await expect(kanban.getByRole('heading', { name: /Vues/ })).toContainText('1');
    await expect(kanban.getByRole('heading', { name: /Refusées/ })).toContainText('1');
    // Accepter sans entretien : refusé avec la raison
    await page.getByLabel('Déplacer vers').first().selectOption({ label: 'Acceptées' });
    await expect(page.getByText('Programmez d\'abord un entretien.')).toBeVisible();
    // Vers « Entretien » : le dossier s'ouvre sur la programmation
    await kanban.locator('[data-test=carte-kanban]', { hasText: 'Awa1' }).getByLabel('Déplacer vers').selectOption({ label: 'Entretien' });
    await expect(page.locator('.decision')).toContainText('Programmer un entretien');
  });

  test('notes internes : ajouter et voir l\'auteur', async ({ page }) => {
    let envoye: unknown = null;
    await simuler(page, {
      ...pageOffre([candidature(1, { notes_count: 1 })]),
      'GET /api/candidature/1/notes': { notes: [
        { id: 5, texte: 'Bon niveau en Excel.', auteur: 'Fatou Camara', cree_le: '2026-12-24T10:00:00Z', modifiee: false, modifiable: false, modifiable_jusqu_a: '2026-12-24T10:15:00Z' },
      ] },
      'POST /api/candidature/1/notes': (route) => {
        envoye = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Note ajoutée.', note: { id: 6, texte: 'À rappeler lundi.', auteur: 'Awa Diallo',
          cree_le: new Date().toISOString(), modifiee: false, modifiable: true, modifiable_jusqu_a: new Date(Date.now() + 900_000).toISOString() } } };
      },
    });
    await page.goto('/entreprisedashboard/afficher/101');
    await page.getByRole('button', { name: 'Ouvrir le dossier du candidat' }).click();
    const notes = page.locator('.notes-internes');
    await expect(notes).toContainText('jamais par la personne candidate');
    await expect(notes.locator('[data-test=note-interne]').first()).toContainText('Fatou Camara');
    await notes.getByLabel('Ajouter une note').fill('À rappeler lundi.');
    await notes.getByRole('button', { name: 'Ajouter la note' }).click();
    await expect.poll(() => envoye).toEqual({ texte: 'À rappeler lundi.' });
    await expect(notes.locator('[data-test=note-interne]')).toHaveCount(2);
    await expect(notes.getByRole('button', { name: 'Modifier' })).toHaveCount(1);
  });

  test('modèle de message : remplit le message avec le prénom et l\'offre', async ({ page }) => {
    await simuler(page, {
      ...pageOffre([candidature(1)]),
      'GET /api/entreprise/me/modeles-messages': { limite: 3, variables: ['prenom', 'offre', 'entreprise'], entreprise: 'Atelier Numérique Test',
        modeles: [{ id: 1, nom: 'Refus poli', statut: 'refusee', texte: 'Bonjour {prenom}, merci pour « {offre} ». {entreprise}' }] },
    });
    await page.goto('/entreprisedashboard/afficher/101');
    await page.getByRole('button', { name: 'Refuser la candidature' }).click();
    await page.getByLabel('Utiliser un modèle').selectOption({ label: 'Refus poli' });
    await expect(page.getByLabel(/Message au candidat/)).toHaveValue(`Bonjour Awa1, merci pour « ${OFFRES[0].titre} ». Atelier Numérique Test`);
  });

  test('CV anonyme : libellé, ni contact ni CV, explication', async ({ page }) => {
    await simuler(page, pageOffre([anonyme]));
    await page.goto('/entreprisedashboard/afficher/101');
    await expect(page.getByRole('button', { name: /Candidature n°9/ }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Télécharger le CV' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Ouvrir le dossier du candidat' }).click();
    await expect(page.locator('[data-test=encart-anonyme]')).toContainText('visibles quand un entretien sera programmé');
    await expect(page.locator('.dossier')).not.toContainText('Contact');
    await expect(page.locator('.dossier')).toContainText('Comptabilité');
  });

  test('page Modèles de messages : créer un modèle', async ({ page }) => {
    let corps: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/entreprise/me/modeles-messages': { limite: 3, variables: ['prenom', 'offre', 'entreprise'], entreprise: 'Atelier', modeles: [] },
      'POST /api/entreprise/me/modeles-messages': (route) => {
        corps = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Modèle enregistré.', modele: { id: 3, ...(corps as object) } } };
      },
    });
    await page.goto('/entreprisedashboard/modeles');
    await expect(page.locator('[data-test=compteur-modeles]')).toHaveText('0 modèle(s) sur 3');
    await page.getByRole('button', { name: 'Nouveau modèle' }).click();
    await page.getByLabel('Nom du modèle').fill('Refus poli');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect.poll(() => corps).toMatchObject({ nom: 'Refus poli', statut: 'refusee' });
    await expect(page.locator('[data-test=modele]')).toHaveCount(1);
    await expect(page.locator('[data-test=compteur-modeles]')).toHaveText('1 modèle(s) sur 3');
  });
});

test('candidat : il sait que son CV reste anonyme jusqu\'à l\'entretien', async ({ page }) => {
  await connecter(page, 'etudiant');
  await simuler(page, { 'GET /api/public/offres/101': { ...OFFRES[0], cv_anonyme: true } });
  await page.goto('/dashboardetudiant/offres/101/postuler');
  await expect(page.locator('[data-test=info-cv-anonyme]')).toContainText('restent cachés à l\'entreprise jusqu\'à l\'entretien');
});
