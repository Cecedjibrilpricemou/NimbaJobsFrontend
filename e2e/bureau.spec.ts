import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 8.1 premium : NimbaJobs Bureau, clients et dossiers (limite gratuite, statuts, droits). */
const TOUTES = ['offres', 'candidatures', 'decider', 'stages', 'profil', 'membres', 'abonnement', 'historique', 'bureau', 'bureau_gerer'];
const droits = (permissions: string[], extra = {}) => ({
  proprietaire: permissions === TOUTES, role: 'proprietaire', libelle_role: 'Propriétaire', permissions, lecture_seule: false, entreprise: 'Kaloum', ...extra,
});
const EQUIPE = [
  { id: 1, nom: 'Kaloum Digital', role: 'Propriétaire' },
  { id: 12, nom: 'Awa Diallo', role: 'Administrateur' },
];
const STATUTS = { ouvert: 'Ouvert', en_attente: 'En attente', termine: 'Terminé', archive: 'Archivé' };
const contexte = (en_cours: number, limite: number | null = 10) => ({ statuts: STATUTS, equipe: EQUIPE, limite, en_cours, moi: 1 });
const CLIENT = { id: 4, nom: 'Boutique Kaloum', type: 'entreprise', telephone: '+224 620 00 00 00', email: null, adresse: null, note: null, dossiers_count: 1, dossiers_en_cours_count: 1 };
const dossier = (extra = {}) => ({
  id: 9, numero: 3, titre: 'Déclaration TVA de janvier', statut: 'ouvert', client: { id: 4, nom: 'Boutique Kaloum' },
  responsable: { id: 12, nom: 'Awa Diallo', actif: true }, echeance: '2026-12-20', en_retard: true, termine_le: null, modifie_le: '2026-12-24T10:00:00Z',
  description: 'Pièces reçues le 18.', client_detail: { telephone: '+224 620 00 00 00' }, cree_le: '2026-12-10T08:00:00Z', ...extra,
});

test.describe('Bureau', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('liste, filtres envoyés à l\'API et création d\'un dossier', async ({ page }) => {
    const appels: string[] = [];
    let envoye: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/dossiers': (route) => {
        appels.push(new URL(route.request().url()).search);
        return { dossiers: [dossier()], ...contexte(3) };
      },
      'GET /api/bureau/clients': { clients: [CLIENT], types: [] },
      'POST /api/bureau/dossiers': (route) => {
        envoye = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Dossier créé.', dossier: dossier({ id: 10, numero: 4, titre: 'Bilan annuel', en_retard: false, echeance: null }) } };
      },
      'GET /api/bureau/dossiers/10': { dossier: dossier({ id: 10, numero: 4, titre: 'Bilan annuel', en_retard: false, echeance: null }), ...contexte(4) },
    });
    await page.goto('/entreprisedashboard/bureau');
    await expect(page.getByRole('link', { name: 'Bureau' })).toBeVisible();
    await expect(page.locator('[data-test=compteur-dossiers]')).toHaveText('3 dossier(s) en cours sur 10');
    const ligne = page.locator('[data-test=dossier]');
    await expect(ligne).toHaveCount(1);
    await expect(ligne).toContainText('#3 Déclaration TVA de janvier');
    await expect(ligne).toContainText('Boutique Kaloum');
    await expect(ligne).toContainText('En retard');

    await page.locator('label[for=fs-termine]').click();
    await page.locator('#filtre-responsable').selectOption('moi');
    await expect.poll(() => appels.at(-1)).toContain('statut=termine');
    await expect.poll(() => appels.at(-1)).toContain('responsable=moi');

    await page.getByRole('button', { name: 'Nouveau dossier' }).click();
    const form = page.locator('[data-test=formulaire-dossier]');
    await form.getByLabel('Titre').fill('Bilan annuel');
    await form.getByLabel('Client').selectOption({ label: 'Boutique Kaloum' });
    await expect(form.getByLabel('Responsable')).toHaveValue(/Kaloum Digital|1/);
    await form.getByRole('button', { name: 'Créer le dossier' }).click();
    await expect.poll(() => envoye).toMatchObject({ titre: 'Bilan annuel', client_id: 4, responsable_id: 1 });
    await expect(page).toHaveURL(/\/entreprisedashboard\/bureau\/dossiers\/10$/);
    await expect(page.getByRole('heading', { name: '#4 Bilan annuel' })).toBeVisible();
  });

  test('limite gratuite atteinte : pas de bouton, lien vers le pass', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/dossiers': { dossiers: [dossier()], ...contexte(10) },
    });
    await page.goto('/entreprisedashboard/bureau');
    await expect(page.locator('[data-test=compteur-dossiers]')).toHaveText('10 dossier(s) en cours sur 10');
    await expect(page.getByRole('button', { name: 'Nouveau dossier' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Prendre un pass pour ne plus avoir de limite' })).toBeVisible();
  });

  test('détail : terminer le dossier envoie le statut', async ({ page }) => {
    let envoye: Record<string, unknown> | null = null;
    let statut = 'ouvert';
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/dossiers/9': () => ({ dossier: dossier({ statut }), ...contexte(3) }),
      'PUT /api/bureau/dossiers/9': (route) => {
        envoye = route.request().postDataJSON();
        statut = 'termine';
        return { message: 'Statut du dossier : terminé.', dossier: dossier({ statut }) };
      },
    });
    await page.goto('/entreprisedashboard/bureau/dossiers/9');
    await expect(page.getByRole('heading', { name: '#3 Déclaration TVA de janvier' })).toBeVisible();
    await expect(page.getByText(', en retard')).toBeVisible();
    await page.getByRole('button', { name: 'Terminer' }).click();
    await expect.poll(() => envoye).toEqual({ statut: 'termine' });
    await expect(page.getByRole('button', { name: 'Archiver' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Rouvrir' })).toBeVisible();
  });

  test('clients : ajouter, ouvrir la fiche, supprimer un client sans dossier', async ({ page }) => {
    let cree: Record<string, unknown> | null = null;
    let supprime = false;
    const nouveau = { id: 5, nom: 'Mariama Bah', type: 'personne', telephone: '620 11 22 33', email: null, adresse: null, note: null, dossiers_count: 0, dossiers_en_cours_count: 0 };
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/clients': { clients: [CLIENT], types: [] },
      'POST /api/bureau/clients': (route) => {
        cree = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Client ajouté.', client: nouveau } };
      },
      'GET /api/bureau/clients/5': { client: nouveau, dossiers: [] },
      'DELETE /api/bureau/clients/5': () => { supprime = true; return { message: 'Client supprimé.' }; },
    });
    await page.goto('/entreprisedashboard/bureau/clients');
    await expect(page.locator('[data-test=client]')).toHaveCount(1);
    await expect(page.locator('[data-test=client]')).toContainText('1 en cours');
    await page.getByRole('button', { name: 'Nouveau client' }).click();
    const form = page.locator('[data-test=formulaire-client]');
    await form.locator('#c-nom').fill('Mariama Bah');
    await form.locator('#c-tel').fill('620 11 22 33');
    await form.getByRole('button', { name: 'Enregistrer' }).click();
    await expect.poll(() => cree).toMatchObject({ nom: 'Mariama Bah', type: 'personne', telephone: '620 11 22 33' });
    await expect(page).toHaveURL(/\/bureau\/clients\/5$/);
    await expect(page.getByText('Aucun dossier pour ce client.')).toBeVisible();
    await page.getByRole('button', { name: 'Supprimer le client' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer' }).click();
    await expect.poll(() => supprime).toBe(true);
    await expect(page).toHaveURL(/\/bureau\/clients$/);
  });

  test('Lecteur : voit les dossiers mais sans bouton pour gérer', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(['candidatures', 'bureau'], { proprietaire: false, role: 'lecteur', libelle_role: 'Lecteur' }),
      'GET /api/bureau/dossiers': { dossiers: [dossier()], ...contexte(3) },
      'GET /api/bureau/dossiers/9': { dossier: dossier(), ...contexte(3) },
    });
    await page.goto('/entreprisedashboard/bureau');
    await expect(page.locator('[data-test=dossier]')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Nouveau dossier' })).toHaveCount(0);
    await page.locator('[data-test=dossier] a').first().click();
    await expect(page.getByRole('heading', { name: '#3 Déclaration TVA de janvier' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Terminer' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Modifier' })).toHaveCount(0);
  });

  test('sans le droit « Bureau » : pas d\'entrée dans le menu', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(['offres', 'candidatures', 'decider'], { proprietaire: false, role: 'recruteur', libelle_role: 'Recruteur' }),
    });
    await page.goto('/entreprisedashboard/historique');
    await expect(page.getByRole('link', { name: 'Recrues' }).or(page.getByRole('link', { name: 'Offres' })).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Bureau' })).toHaveCount(0);
  });
});
