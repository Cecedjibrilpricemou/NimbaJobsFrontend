import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot A3.2 : publier un petit boulot, page publique, modération et blocage des comptes candidats. */
const TYPES = { cni: 'Carte d\'identité', passeport: 'Passeport', carte_consulaire: 'Carte consulaire', permis: 'Permis de conduire' };
const identite = (statut: string | null) => ({
  verification: statut ? { statut, type_piece: 'cni', motif: null, soumis_le: '2026-12-20T09:00:00Z', decide_le: '2026-12-21T09:00:00Z' } : null,
  telephone_requis: false, types: TYPES,
});
const LIMITES = { en_ligne: 0, max_en_ligne: 3, cette_semaine: 0, max_par_semaine: 5 };

/** "2027-01-10T08:00" : un jour de la semaine prochaine, heure locale */
function champDate(jours: number, heure: number): string {
  const d = new Date(Date.now() + jours * 86400000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(heure)}:00`;
}

const MISSION = {
  id: 31, titre: 'Aide pour un déménagement', description: 'Porter des cartons du 2e étage jusqu\'au camion, samedi matin.',
  categorie: 'demenagement', pays: 'Guinée', a_distance: false, ville: 'Conakry', quartier: 'Kaloum',
  debut_le: '2027-01-09T08:00:00+00:00', fin_le: '2027-01-09T12:00:00+00:00', nombre_personnes: 2,
  salaire: '100000.00', devise: 'GNF', salaire_periode: 'mission', etat: 'en_verification', candidatures_count: 0, created_at: '2026-12-22T09:00:00+00:00',
};

test.describe('Candidat : publier un petit boulot', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'etudiant');
  });

  test('champs obligatoires, envoi, puis la mission attend la vérification', async ({ page }) => {
    let corps: Record<string, unknown> | null = null;
    let liste: unknown[] = [];
    await simuler(page, {
      'GET /api/identite': identite('verifiee'),
      'GET /api/petits-boulots/mes': () => ({ petits_boulots: liste, identite_verifiee: true, limites: LIMITES, categories: {} }),
      'POST /api/petits-boulots': (route) => {
        corps = route.request().postDataJSON();
        liste = [MISSION];
        return { statut: 201, corps: { message: 'Votre petit boulot est enregistré. Notre équipe le vérifie avant sa mise en ligne (sous 24 h).', en_verification: true, petit_boulot: MISSION } };
      },
    });
    await page.goto('/dashboardetudiant/petits-boulots');
    await expect(page.getByRole('heading', { name: 'Mes missions' })).toBeVisible();
    await expect(page.getByText('En ligne : 0 sur 3')).toBeVisible();

    await page.getByRole('button', { name: 'Publier', exact: true }).click();
    await expect(page.getByText('Le titre doit faire au moins 5 caractères.')).toBeVisible();
    await expect(page.getByText('Choisissez une catégorie.')).toBeVisible();
    await expect(page.getByText('Indiquez le montant : il est obligatoire pour un petit boulot.')).toBeVisible();
    expect(corps).toBeNull();

    await page.getByLabel('Titre').fill('Aide pour un déménagement');
    await page.getByText('Déménagement', { exact: true }).click();
    await page.getByLabel('Description').fill('Porter des cartons du 2e étage jusqu\'au camion, samedi matin.');
    await page.getByLabel('Ville').fill('Conakry');
    await page.getByLabel('Quartier').fill('Kaloum');
    await page.getByLabel('Début (date et heure)').fill(champDate(5, 8));
    // Moins d'une heure : refusé
    await page.getByLabel('Fin (date et heure)').fill(champDate(5, 8).replace(':00', ':30'));
    await page.getByRole('button', { name: 'Publier', exact: true }).click();
    await expect(page.getByText('La mission doit durer au moins 1 heure.')).toBeVisible();
    await page.getByLabel('Fin (date et heure)').fill(champDate(5, 12));
    await page.getByLabel('Personnes recherchées').fill('2');
    await page.locator('#pb-montant').fill('100000');
    await page.getByRole('button', { name: 'Publier', exact: true }).click();

    await expect.poll(() => corps).not.toBeNull();
    expect(corps).toMatchObject({ titre: 'Aide pour un déménagement', categorie: 'demenagement', pays: 'Guinée', ville: 'Conakry',
      quartier: 'Kaloum', a_distance: false, nombre_personnes: 2, salaire: 100000, devise: 'GNF', salaire_periode: 'mission' });
    expect(new Date(corps!['fin_le'] as string).getTime() - new Date(corps!['debut_le'] as string).getTime()).toBe(4 * 3600_000);
    await expect(page.getByText('Votre petit boulot est enregistré.', { exact: false })).toBeVisible();
    const carte = page.locator('.mission').first();
    await expect(carte).toContainText('En vérification');
    await expect(carte).toContainText('2 personnes recherchées');
    await expect(carte).toContainText(/100\s000 GNF pour la mission/);
  });

  test('identité pas encore vérifiée : la mission se prépare et reste en brouillon', async ({ page }) => {
    await simuler(page, {
      'GET /api/identite': identite(null),
      'GET /api/petits-boulots/mes': { petits_boulots: [], identite_verifiee: false, limites: LIMITES, categories: {} },
    });
    await page.goto('/dashboardetudiant/petits-boulots');
    await expect(page.getByRole('button', { name: 'Publier', exact: true })).toHaveCount(0);
    await page.getByLabel('Titre').fill('Cours de maths pour un collégien');
    await page.locator('app-gestion-petits-boulots').getByRole('button', { name: 'Faire vérifier mon identité' }).click();
    await expect(page.locator('#type-piece')).toBeFocused();

    await page.reload();
    await expect(page.getByLabel('Titre')).toHaveValue('Cours de maths pour un collégien');
  });

  test('un compte bloqué pendant la session est déconnecté avec le motif', async ({ page }) => {
    await simuler(page, {
      'GET /api/identite': identite('verifiee'),
      'GET /api/petits-boulots/mes': { statut: 403, corps: { message: 'Votre compte est bloqué. Motif : annonces trompeuses.', compte_bloque: true } },
    });
    await page.goto('/dashboardetudiant/petits-boulots');
    await expect(page.getByText('Votre compte est bloqué. Motif : annonces trompeuses.')).toBeVisible();
    await expect(page).toHaveURL(/\/connexion/);
    expect(await page.evaluate(() => localStorage.getItem('token_key'))).toBeNull();
  });
});

test('entreprise : menu « Petits boulots » et publication sans pièce d\'identité', async ({ page }) => {
  await connecter(page, 'entreprise');
  await simuler(page, {
    'GET /api/petits-boulots/mes': { petits_boulots: [{ ...MISSION, etat: 'en_ligne' }], identite_verifiee: true, limites: null, categories: {} },
  });
  await page.goto('/entreprisedashboard/petits-boulots');
  await expect(page.getByRole('link', { name: 'Petits boulots' })).toBeVisible();
  await expect(page.locator('.mission')).toContainText('En ligne');
  await expect(page.getByText('En ligne : ', { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: 'Publier un petit boulot' }).click();
  await expect(page.getByRole('button', { name: 'Publier', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Faire vérifier mon identité' })).toHaveCount(0);
});

test('page publique : nom court, identité vérifiée, bouton « Proposer mon aide »', async ({ page }) => {
  await simuler(page, {
    'GET /api/public/offres/31': {
      ...MISSION, type: 'petit_boulot', remuneration: 'montant', mode_travail: 'sur_site', location: 'Conakry', statut: 'en_attente',
      moderation: 'publiee', duree: '4 h', date_debut: '2027-01-09', date_fin: '2027-01-09', entreprise_id: null, entreprise: null, user_id: 12,
      entreprise_nom: 'Awa C.', publie_par: { nom: 'Awa C.', ville: 'Conakry', identite_verifiee: true }, created_at: '2026-12-22T09:00:00Z',
    },
  });
  await page.goto('/offres/31');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Aide pour un déménagement');
  await expect(page.locator('.bandeau')).toContainText('Petit boulot');
  await expect(page.locator('.bandeau')).toContainText('Awa C.');
  await expect(page.locator('.bandeau')).toContainText('2 personnes recherchées');
  await expect(page.locator('.bandeau')).toContainText('Kaloum, Conakry, Guinée');
  await expect(page.locator('.criteres')).toContainText('Déménagement');
  await expect(page.locator('.carte-entreprise')).toContainText('Identité vérifiée');
  await expect(page.getByRole('link', { name: 'Proposer mon aide' })).toHaveAttribute('href', '/offre/31/postuler');
  await expect(page.getByRole('link', { name: 'Postuler', exact: true })).toHaveCount(0);
  await expect(page.getByText('La candidature se fait directement auprès de l\'organisme.')).toHaveCount(0);
});

test.describe('Admin', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'admin');
  });

  test('bloquer puis débloquer un compte candidat (motif obligatoire)', async ({ page }) => {
    let corps: Record<string, unknown> | null = null;
    let debloque = false;
    await simuler(page, {
      'GET /api/etudiantliste': { status: 'succes', liste_des_etudiants: [{ id: '12', email: 'awa@exemple.test', role: 'etudiant', created_at: '2026-12-01T08:00:00Z',
        candidatures_count: 0, bloque_le: null, motif_blocage: null, profile: { nom: 'Camara', prenom: 'Awa', type_profil: 'etudiant', pays: 'Guinée' } }] },
      'PUT /api/admin/candidats/12/bloquer': (route) => {
        corps = route.request().postDataJSON();
        return { message: 'Compte bloqué. La personne en est informée par email.', bloque_le: '2026-12-22T09:00:00Z', motif_blocage: 'Annonces trompeuses signalées.' };
      },
      'PUT /api/admin/candidats/12/debloquer': () => { debloque = true; return { message: 'Compte débloqué. La personne en est informée par email.' }; },
    });
    await page.goto('/admin/listeetudiant');
    await page.getByRole('button', { name: 'Bloquer le compte' }).click();
    const fenetre = page.getByRole('alertdialog');
    await fenetre.getByLabel('Motif du blocage').fill('Court');
    await fenetre.getByRole('button', { name: 'Bloquer', exact: true }).click();
    await expect(fenetre.getByText('Le motif doit faire au moins 10 caractères.')).toBeVisible();
    expect(corps).toBeNull();
    await fenetre.getByLabel('Motif du blocage').fill('Annonces trompeuses signalées.');
    await fenetre.getByRole('button', { name: 'Bloquer', exact: true }).click();
    await expect.poll(() => corps).toEqual({ motif: 'Annonces trompeuses signalées.' });
    await expect(page.locator('tbody')).toContainText('Bloqué');
    await expect(page.locator('tbody')).toContainText('Annonces trompeuses signalées.');

    await page.getByRole('button', { name: 'Débloquer le compte' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Débloquer', exact: true }).click();
    await expect.poll(() => debloque).toBe(true);
    await expect(page.getByRole('button', { name: 'Bloquer le compte' })).toBeVisible();
  });

  test('signalements : petit boulot d\'un particulier, première mission, suspendre possible', async ({ page }) => {
    await simuler(page, {
      'GET /api/admin/signalements': { offres: [{
        id: 31, titre: 'Aide pour un déménagement', type: 'petit_boulot', description: MISSION.description, recruteur: 'Awa C.', entreprise: null,
        particulier: { id: 12, nom: 'Awa Camara', email: 'awa@exemple.test', bloque: false, premiere_mission: true },
        moderation: 'en_verification', moderation_motif: 'Première mission de cette personne : vérification systématique.',
        moderation_decision: null, moderation_decide_le: null, created_at: '2026-12-22T09:00:00Z', signalements: [],
      }] },
    });
    await page.goto('/admin/signalements');
    const carte = page.locator('article').first();
    await expect(carte).toContainText('Awa Camara');
    await expect(carte).toContainText('Première mission');
    await expect(carte).toContainText('Petit boulot');
    await expect(carte.getByRole('button', { name: /Suspendre l'entreprise/ })).toHaveCount(0);
    await carte.getByRole('button', { name: /Bloquer la personne/ }).click();
    await expect(carte.getByText('Motif du blocage (envoyé à la personne)')).toBeVisible();
  });
});
