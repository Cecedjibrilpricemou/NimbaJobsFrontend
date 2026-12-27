import { expect, test } from '@playwright/test';
import { connecter, OFFRES, simuler } from './outils';

/** Lots C1 à C4 « Cabinets » : compte cabinet, mandats des clients. */
const TOUTES = ['offres', 'candidatures', 'decider', 'stages', 'profil', 'membres', 'abonnement', 'historique', 'bureau', 'bureau_gerer', 'mandats'];
const droits = (cabinet: boolean, permissions = TOUTES) => ({
  proprietaire: true, role: 'proprietaire', libelle_role: 'Propriétaire', permissions, lecture_seule: false, entreprise: 'Kaloum RH', cabinet,
});
const EQUIPE = [{ id: 1, nom: 'Mariama Bah', role: 'Propriétaire' }];
const mandat = (extra = {}) => ({
  id: 7, numero: 1, reference: 'M-1', client: { id: 3, nom: 'Banque du Golfe' }, poste: 'Chargé de clientèle', nombre_postes: 3,
  lieu: 'Conakry', type_contrat: 'cdi', date_limite: '2027-02-01', conditions: 'Licence en gestion', statut: 'ouvert', en_retard: false,
  jours_restants: 5, responsable: { id: 1, nom: 'Mariama Bah', actif: true }, cree_le: '2027-01-15T10:00:00Z', cloture_le: null, ...extra,
});
const liste = (mandats = [mandat()]) => ({ mandats, clients: [{ id: 3, nom: 'Banque du Golfe' }], equipe: EQUIPE, statuts: {}, contrats: [] });

test.describe('Cabinets : compte cabinet et mandats', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('activer le compte cabinet dans les paramètres : le menu affiche Mandats', async ({ page }) => {
    let cabinet = false;
    let envoi: unknown;
    await simuler(page, {
      'GET /api/entreprise/me/droits': () => droits(cabinet),
      'GET /api/entreprise/parame': { nom_entreprise: 'Kaloum RH', secteur_activite: 'Ressources humaines', contact: 'Mariama Bah', localisation: 'Conakry', email: 'rh@kaloum.test' },
      'PUT /api/entreprise/me/cabinet': (route) => {
        envoi = route.request().postDataJSON();
        cabinet = true;
        return { message: 'Compte cabinet activé : les pages Mandats sont ajoutées au menu.', cabinet: true };
      },
    });
    await page.goto('/entreprisedashboard/parametre');
    const menu = page.getByRole('navigation').first();
    await expect(page.getByRole('link', { name: 'Mandats' })).toHaveCount(0);
    await page.getByLabel('Je recrute pour des clients (compte cabinet)').check();
    await expect.poll(() => envoi).toEqual({ actif: true });
    await expect(page.getByText('Compte cabinet activé', { exact: false }).first()).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Mandats' })).toBeVisible();
    await expect(page.getByLabel('Je recrute pour des clients (compte cabinet)')).toBeChecked();
  });

  test('créer un mandat pour un nouveau client puis le marquer pourvu', async ({ page }) => {
    let cree: Record<string, unknown> | undefined;
    let statut: unknown;
    const recherches: string[] = [];
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(true),
      'GET /api/entreprise/me/mandats': (route) => { recherches.push(new URL(route.request().url()).search); return liste(); },
      'POST /api/entreprise/me/mandats': (route) => {
        cree = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Mandat créé.', mandat: mandat({ id: 8, reference: 'M-2', poste: 'Comptable', client: { id: 4, nom: 'ONG Santé Plus' } }) } };
      },
      'GET /api/entreprise/me/mandats/8': { mandat: mandat({ id: 8, reference: 'M-2', poste: 'Comptable', client: { id: 4, nom: 'ONG Santé Plus' } }) },
      'PUT /api/entreprise/me/mandats/8': (route) => {
        statut = route.request().postDataJSON();
        return { message: 'Mandat enregistré.', mandat: mandat({ id: 8, reference: 'M-2', poste: 'Comptable', statut: 'pourvu', jours_restants: null }) };
      },
    });
    await page.goto('/entreprisedashboard/mandats');
    const ligne = page.locator('[data-test=mandat]');
    await expect(ligne).toHaveCount(1);
    await expect(ligne).toContainText('M-1 · Chargé de clientèle');
    await expect(ligne).toContainText('Banque du Golfe');
    await expect(ligne).toContainText('5 jours restants');
    expect(recherches[0]).toContain('statut=en_cours');

    await page.getByRole('button', { name: 'Nouveau mandat' }).click();
    const form = page.locator('[data-test=formulaire-mandat]');
    await expect(form.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    await form.getByLabel('Client').selectOption({ label: '+ Nouveau client' });
    await form.getByLabel('Nom du nouveau client').fill('ONG Santé Plus');
    await form.getByLabel('Poste à pourvoir').fill('Comptable');
    await form.getByLabel('Nombre de personnes').fill('2');
    await form.getByLabel('Contrat').selectOption({ label: 'CDD' });
    await form.getByRole('button', { name: 'Enregistrer' }).click();
    await expect.poll(() => cree).toEqual(expect.objectContaining({ nouveau_client: 'ONG Santé Plus', poste: 'Comptable', nombre_postes: 2, type_contrat: 'cdd' }));
    await expect(page).toHaveURL(/\/entreprisedashboard\/mandats\/8$/);
    await expect(page.getByRole('heading', { name: 'M-2 · Comptable' })).toBeVisible();
    await expect(page.getByText('ONG Santé Plus')).toBeVisible();

    await page.getByRole('button', { name: 'Marquer pourvu' }).click();
    await expect.poll(() => statut).toEqual({ statut: 'pourvu' });
    await expect(page.locator('[data-test=statut-mandat]')).toHaveText('Pourvu');
    await expect(page.getByRole('button', { name: 'Rouvrir' })).toBeVisible();
  });

  test('publier une offre confidentielle depuis la fiche du mandat', async ({ page }) => {
    let envoi: Record<string, unknown> | undefined;
    const offres: unknown[] = [];
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(true),
      'GET /api/entreprise/me/mandats/7': () => ({ mandat: mandat({ offres_count: offres.length, candidatures_count: 0 }), offres }),
      'GET /api/entreprise/me/mandats': liste([mandat(), mandat({ id: 9, reference: 'M-3', poste: 'Ancien poste', statut: 'pourvu' })]),
      'POST /api/offre': (route) => {
        envoi = route.request().postDataJSON();
        offres.push({ id: 55, titre: 'Assistant marketing', statut: 'ouvert', type: 'stage', client_confidentiel: true, date_fin: '2027-03-10', candidatures_count: 0 });
        return { statut: 201, corps: { message: 'Offre publiée.', offre: { id: 55 } } };
      },
    });
    await page.goto('/entreprisedashboard/mandats/7');
    await expect(page.getByText('Aucune offre pour ce mandat', { exact: false })).toBeVisible();
    await page.getByRole('link', { name: 'Publier une offre pour ce mandat' }).click();
    await expect(page).toHaveURL(/ajoutoffre\?mandat=7$/);
    const choix = page.getByLabel('Pour quel mandat ?');
    await expect(choix).toHaveValue('7');
    // Un mandat clôturé n'est pas proposé
    await expect(choix.locator('option')).toHaveCount(2);
    await page.getByLabel('Client confidentiel').check();
    await expect(page.getByText('Recrute pour un client confidentiel', { exact: false })).toBeVisible();

    await page.getByLabel('Titre de l\'offre').fill('Assistant marketing');
    await page.locator('#pays').fill('guin');
    await page.keyboard.press('Enter');
    await page.locator('#location').fill('Conakry');
    await page.locator('#date_debut').fill('2027-01-10');
    await page.locator('#date_fin').fill('2027-03-10');
    await page.locator('#duree').fill('3 mois');
    await page.locator('#description').fill('Participer aux campagnes de communication et aux réseaux sociaux du client.');
    await page.locator('label[for=remuneration-a_negocier]').click();
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect.poll(() => envoi).toEqual(expect.objectContaining({ mandat_id: 7, client_confidentiel: true }));
    await expect(page).toHaveURL(/\/entreprisedashboard\/mandats\/7$/);
    const ligne = page.locator('[data-test=offre-mandat]');
    await expect(ligne).toHaveCount(1);
    await expect(ligne).toContainText('Assistant marketing');
    await expect(ligne).toContainText('Client confidentiel');
  });

  test('page publique : client confidentiel ou nommé', async ({ page }) => {
    await simuler(page, {
      'GET /api/public/offres/101': { ...OFFRES[0], mandat_id: 7, client_confidentiel: true, pour_client: { confidentiel: true, nom: null }, reactivite: null },
      'GET /api/public/offres/102': { ...OFFRES[1], mandat_id: 8, pour_client: { confidentiel: false, nom: 'Banque du Golfe' }, reactivite: null },
    });
    await page.goto('/offres/101');
    await expect(page.locator('[data-test=pour-client]')).toHaveText(/Recrute pour un client confidentiel/);
    await page.goto('/offres/102');
    await expect(page.locator('[data-test=pour-client]')).toHaveText(/Recrute pour le compte de Banque du Golfe/);
  });

  test('compte non cabinet : la page Mandats renvoie vers les paramètres', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(false),
      'GET /api/entreprise/me/mandats': { statut: 403, corps: { message: 'Cette page est réservée aux comptes cabinet. Activez le compte cabinet dans les paramètres.', cabinet_requis: true } },
    });
    await page.goto('/entreprisedashboard/mandats');
    await expect(page.getByText('Cette page est réservée aux comptes cabinet.', { exact: false })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ouvrir les paramètres' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Mandats' })).toHaveCount(0);
  });
});
