import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 7.1 : compétences confirmées, expériences vérifiées et profil métier. */
const experience = (id: number, champs: Record<string, unknown> = {}) => ({
  id, source: 'stage', type: 'emploi', titre: 'Comptable', structure: 'Kaloum Services', debut: '2026-03-01', fin: '2026-11-30',
  competences: ['Excel', 'Sage'], recommande: true, attestation_code: 'AB12CD34EF', confirme_le: '2026-11-30T10:00:00Z', masquee: false, ...champs,
});

test.describe('Candidat : expériences vérifiées et profil métier', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'etudiant');
  });

  test('badge, compétences, masquer sans modifier ; profil métier enregistré', async ({ page }) => {
    let masquage: unknown = null;
    let profil: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/profile': {
        type_profil: 'professionnel', prenom: 'Mamadou', nom: 'Bah', pays: 'Guinée', sexe: 'Masculin', date_naissance: '1995-04-02',
        telephone: '+224 620 00 00 02', domaine: 'BTP et génie civil', poste: 'Électricien', experience: '6-10', competences: ['Électricité'],
        metier: null, annees_experience: null, quartier: null, presentation_courte: null, a_un_cv: false, alertes_email: true,
      },
      'GET /api/experiences-verifiees': { experiences: [
        experience(1),
        experience(2, { source: 'petit_boulot', type: 'petit_boulot', titre: 'Aide pour un déménagement', structure: 'Awa C.',
          debut: '2026-12-05', fin: '2026-12-05', competences: ['Ponctualité'], recommande: null }),
      ] },
      'PUT /api/experiences-verifiees/1': (route) => {
        masquage = route.request().postDataJSON();
        return { message: 'Expérience masquée : les recruteurs ne la voient plus.', experience: experience(1, { masquee: true }) };
      },
      'PUT /api/profile': (route) => {
        profil = route.request().postDataJSON();
        return { message: 'Profil mis à jour avec succès.', profile: {} };
      },
    });
    await page.goto('/dashboardetudiant/profil');

    const bloc = page.locator('section[aria-labelledby=titre-experiences]');
    const experiences = bloc.locator('.experiences > li');
    await expect(experiences).toHaveCount(2);
    const premiere = experiences.first();
    await expect(premiere).toContainText('Comptable');
    await expect(premiere).toContainText('Kaloum Services');
    await expect(premiere).toContainText('Vérifié par NimbaJobs');
    await expect(premiere).toContainText('Recommandé par l’entreprise');
    await expect(premiere.locator('.puces li')).toHaveText(['Excel', 'Sage']);
    await expect(experiences.nth(1)).toContainText('Petit boulot');
    // Rien à modifier : seulement masquer ou afficher
    await expect(bloc.locator('input, textarea')).toHaveCount(0);

    await premiere.getByRole('button', { name: 'Masquer aux recruteurs' }).click();
    await expect(premiere).toContainText('Masquée : les recruteurs ne la voient pas');
    await expect(premiere.getByRole('button', { name: 'Afficher aux recruteurs' })).toBeVisible();
    expect(masquage).toEqual({ masquee: true });

    await page.getByLabel('Métier', { exact: true }).fill('Électricien');
    await page.getByLabel('Années d’expérience').fill('7');
    await page.getByLabel('Quartier', { exact: true }).fill('Matoto');
    await page.getByLabel('Présentation courte').fill('Électricien depuis 7 ans, je fais les installations et les dépannages.');
    await page.getByRole('button', { name: 'Enregistrer le profil' }).click();
    await expect.poll(() => profil).not.toBeNull();
    expect(profil).toMatchObject({ metier: 'Électricien', annees_experience: 7, quartier: 'Matoto',
      presentation_courte: 'Électricien depuis 7 ans, je fais les installations et les dépannages.' });
  });

  test('sans expérience vérifiée : explication', async ({ page }) => {
    await simuler(page, {
      'GET /api/profile': { type_profil: 'etudiant', prenom: 'Mamadou', nom: 'Bah', a_un_cv: false },
      'GET /api/experiences-verifiees': { experiences: [] },
    });
    await page.goto('/dashboardetudiant/profil');
    await expect(page.locator('section[aria-labelledby=titre-experiences]'))
      .toContainText('Quand une entreprise vérifiée clôture votre contrat');
  });
});

test('Recruteur : expériences vérifiées et métier dans le dossier', async ({ page }) => {
  await connecter(page, 'entreprise');
  await simuler(page, {
    'GET /api/candidature': [{
      id: 7, offre_id: '101', user_id: '7', status: 'vue', lettre_motivation: 'Je suis motivé par ce poste.', cv: null, cv_est_fichier: false,
      created_at: '2026-12-20T08:00:00Z', updated_at: '2026-12-20T08:00:00Z',
      offre: { id: 101, titre: 'Électricien de chantier', entreprise: { id: 1, nom_entreprise: 'Kaloum Services' } },
      user: { id: 7, email: 'candidat7@exemple.test',
        profile: { prenom: 'Mamadou', nom: 'Bah', type_profil: 'professionnel', metier: 'Électricien', annees_experience: 7,
          presentation_courte: 'Installations et dépannages.' },
        experiences_verifiees: [experience(3, { titre: 'Électricien', structure: 'Batiguinée' })] },
    }],
  });
  await page.goto('/entreprisedashboard/listecandidature');
  await page.getByRole('button', { name: 'Ouvrir le dossier du candidat' }).click();
  const dossier = page.locator('.dossier-corps');
  await expect(dossier).toContainText('Électricien · 7 ans d’expérience');
  await expect(dossier).toContainText('« Installations et dépannages. »');
  await expect(dossier.locator('[data-test=experiences-verifiees]')).toBeVisible();
  await expect(dossier.locator('app-experiences-verifiees')).toContainText('Batiguinée');
  await expect(dossier.locator('app-experiences-verifiees')).toContainText('Vérifié par NimbaJobs');
  await expect(dossier.getByRole('button', { name: 'Masquer aux recruteurs' })).toHaveCount(0);
});

test('Entreprise : « Mission terminée » avec compétences et recommandation', async ({ page }) => {
  await connecter(page, 'entreprise');
  let corps: unknown = null;
  const debut = '2027-01-09T08:00:00+00:00';
  const fin = '2027-01-09T12:00:00+00:00';
  const reponse = (status: string) => ({
    id: 1, status, message: 'Bonjour, je suis disponible samedi matin.', a_cv: false, nom: 'Moussa Bah', ville: 'Conakry',
    telephone: '+224 620 00 00 02', message_publieur: null, retenue_le: '2027-01-02T10:00:00+00:00', terminee_le: null,
    competences_proposees: status === 'retenue' ? ['Port de charges', 'Ponctualité', 'Conduite', 'Rangement'] : [],
    annulee_le: null, annulee_par: null, motif_annulation: null, created_at: '2026-12-22T10:00:00+00:00',
  });
  await simuler(page, {
    'GET /api/petits-boulots/mes': { petits_boulots: [{
      id: 31, titre: 'Aide pour un déménagement', description: 'Porter des cartons.', categorie: 'demenagement', pays: 'Guinée', a_distance: false,
      ville: 'Conakry', quartier: 'Kaloum', debut_le: debut, fin_le: fin, nombre_personnes: 1, salaire: '100000.00', devise: 'GNF',
      salaire_periode: 'mission', etat: 'commence', candidatures_count: 1, reponses_nouvelles: 0, retenues: 1, created_at: '2026-12-22T09:00:00+00:00',
    }], identite_verifiee: true, limites: null, categories: {} },
    'GET /api/petits-boulots/31/reponses': { petit_boulot: { id: 31, titre: 'Aide pour un déménagement', nombre_personnes: 1, debut_le: debut, fin_le: fin, commence: true },
      retenues: 1, reponses: [reponse('retenue')] },
    'PUT /api/petits-boulots/reponses/1/terminer': (route) => {
      corps = route.request().postDataJSON();
      return { message: 'Mission terminée pour cette personne.', reponse: reponse('terminee') };
    },
  });
  await page.goto('/entreprisedashboard/petits-boulots');
  await page.getByRole('button', { name: /1 réponse/ }).click();
  await page.locator('.panneau-reponses').getByRole('button', { name: 'Mission terminée' }).click();

  const fenetre = page.getByRole('alertdialog');
  await expect(fenetre).toContainText('(facultatif, 3 au plus)');
  await fenetre.getByText('Port de charges', { exact: true }).click();
  await fenetre.getByText('Ponctualité', { exact: true }).click();
  await fenetre.getByLabel('Autre compétence').fill('Emballage');
  // 3 au plus : les autres cases sont bloquées
  await expect(fenetre.getByRole('checkbox', { name: 'Conduite' })).toBeDisabled();
  await fenetre.getByText('Je recommande', { exact: true }).click();
  await fenetre.getByRole('button', { name: 'Mission terminée' }).click();

  await expect.poll(() => corps).not.toBeNull();
  expect(corps).toEqual({ competences: ['Port de charges', 'Ponctualité', 'Emballage'], recommande: true });
  await expect(page.locator('.panneau-reponses .badge-statut')).toHaveText(/Mission terminée/);
});
