import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 12 : rapport d'impact public, espace Établissements, rattachement du candidat. */
const JETON = 'e'.repeat(40);
const evolution = Array.from({ length: 12 }, (_, i) => ({ mois: `2026-${String(i + 1).padStart(2, '0')}`, candidatures: 40 + i, placements: i % 4 }));
const IMPACT = {
  genere_le: '2026-12-25T10:00:00Z', depuis_le: '2026-01-10',
  chiffres: { candidats_inscrits: 1250, entreprises_verifiees: 84, offres_publiees: 312, candidatures: 4210, personnes_placees: 137,
    petits_boulots_termines: 41, experiences_verifiees: 96, taux_reponse: 78, delai_moyen_jours: 12, femmes_placees_pct: 46 },
  par_pays: [{ libelle: 'Guinée', total: 120 }, { libelle: 'Autres pays', total: 17 }],
  evolution,
};
const ESPACE = (resultats: boolean) => ({
  nom: 'Université de Conakry', type: 'universite', ville: 'Conakry', code: 'UNIV2345', actif: true, etudiants: resultats ? 42 : 2, seuil: 3,
  resultats: resultats ? { avec_cv: 30, dans_cvtheque: 18, ont_candidate: 25, candidatures: 160, entretiens: 22, personnes_placees: 9,
    par_nature: { stage: 7, emploi: 2 }, experiences_verifiees: 6, petits_boulots_termines: 3 } : null,
  filieres: resultats ? [{ libelle: 'Informatique', total: 20 }, { libelle: 'Autres filières', total: 22 }] : [],
  genere_le: '2026-12-25T10:00:00Z',
});

test('rapport d\'impact public', async ({ page }) => {
  await simuler(page, { 'GET /api/public/impact': IMPACT });
  await page.goto('/impact');
  await expect(page.getByRole('heading', { name: 'Notre impact' })).toBeVisible();
  await expect(page.locator('[data-test=impact-places]')).toHaveText('137');
  await expect(page.getByText('dont 46 % de femmes')).toBeVisible();
  await expect(page.locator('[data-test=impact-mois] .colonne')).toHaveCount(12);
  await expect(page.locator('[data-test=impact-pays] li')).toHaveCount(2);
  await expect(page.getByText('78 %')).toBeVisible();
});

test('rapport d\'impact pas encore publié', async ({ page }) => {
  await simuler(page, {});
  await page.goto('/impact');
  await expect(page.getByText('Le rapport d\'impact n\'est pas encore publié.')).toBeVisible();
});

test('espace d\'un établissement : seuil puis résultats', async ({ page }) => {
  let avec = false;
  await simuler(page, { [`GET /api/public/etablissements/${JETON}`]: () => ESPACE(avec) });
  await page.goto(`/etablissement/${JETON}`);
  await expect(page.locator('[data-test=code-etablissement]')).toHaveText('UNIV2345');
  await expect(page.locator('[data-test=etablissement-masque]')).toContainText('3 étudiants');
  avec = true;
  await page.reload();
  await expect(page.locator('[data-test=etudiants]')).toHaveText('42');
  await expect(page.locator('[data-test=resultats-etablissement]')).toContainText('Stages obtenus');
  await expect(page.getByText('Autres filières')).toBeVisible();
});

test('candidat : se rattacher à son établissement dans Mon profil', async ({ page }) => {
  await connecter(page, 'etudiant');
  const envois: unknown[] = [];
  await simuler(page, {
    'GET /api/profile': { type_profil: 'etudiant', prenom: 'Awa', nom: 'Diallo', a_un_cv: false },
    'GET /api/experiences-verifiees': { experiences: [] },
    'GET /api/etablissement': { etablissement: null, depuis: null },
    'PUT /api/etablissement': (route) => {
      envois.push(route.request().postDataJSON());
      return { message: 'Votre profil est rattaché à Université de Conakry.', etablissement: { nom: 'Université de Conakry', type: 'universite', ville: 'Conakry' }, depuis: '2026-12-25T10:00:00Z' };
    },
  });
  await page.goto('/dashboardetudiant/profil');
  const carte = page.locator('[data-test=mon-etablissement]');
  await carte.getByLabel('Code de l\'établissement').fill('univ2345');
  await carte.getByRole('button', { name: 'Me rattacher' }).click();
  await expect.poll(() => envois[0]).toEqual({ code: 'univ2345' });
  await expect(carte).toContainText('Université de Conakry');
  await expect(carte.getByRole('button', { name: 'Me détacher' })).toBeVisible();
});

test('admin : créer un établissement', async ({ page }) => {
  await connecter(page, 'admin');
  const crees: unknown[] = [];
  await simuler(page, {
    'GET /api/admin/etablissements': () => ({ lignes: crees.length ? [{ id: 1, nom: 'Université de Conakry', type: 'universite', ville: 'Conakry', pays: null,
      email_contact: null, code: 'UNIV2345', jeton_espace: JETON, actif: true, etudiants: 0 }] : [] }),
    'POST /api/admin/etablissements': (route) => { crees.push(route.request().postDataJSON()); return { statut: 201, corps: { message: 'Établissement créé. Code à donner aux étudiants : UNIV2345.' } }; },
  });
  await page.goto('/admin/etablissements');
  await expect(page.getByText('Aucun établissement pour le moment.')).toBeVisible();
  await page.getByLabel('Nom', { exact: true }).fill('Université de Conakry');
  await page.getByLabel('Ville').fill('Conakry');
  await page.getByRole('button', { name: 'Créer l\'établissement' }).click();
  await expect.poll(() => crees[0]).toEqual({ nom: 'Université de Conakry', type: 'universite', ville: 'Conakry', pays: null, email_contact: null });
  await expect(page.locator('[data-test=etablissement]')).toContainText('UNIV2345');
});
