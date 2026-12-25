import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 8.3 premium : tâches (dossier, « Tâches »), modèles prêts et personnalisés, dossier créé depuis un modèle. */
const TOUTES = ['offres', 'candidatures', 'decider', 'stages', 'profil', 'membres', 'abonnement', 'historique', 'bureau', 'bureau_gerer'];
const droits = (permissions: string[], extra = {}) => ({
  proprietaire: true, role: 'proprietaire', libelle_role: 'Propriétaire', permissions, lecture_seule: false, entreprise: 'Kaloum', ...extra,
});
const LECTEUR = droits(['candidatures', 'bureau'], { proprietaire: false, role: 'lecteur', libelle_role: 'Lecteur' });
const EQUIPE = [{ id: 1, nom: 'Kaloum Digital', role: 'Propriétaire' }, { id: 12, nom: 'Awa Diallo', role: 'Lecteur' }];
const CONTEXTE = { statuts: { ouvert: 'Ouvert', en_attente: 'En attente', termine: 'Terminé', archive: 'Archivé' }, equipe: EQUIPE, limite: 10, en_cours: 1, moi: 1 };
const DOSSIER = { id: 9, numero: 3, titre: 'Déclaration TVA', statut: 'ouvert', client: null, responsable: null, echeance: null, en_retard: false,
  termine_le: null, modifie_le: null, description: null, client_detail: null, cree_le: '2026-12-10T08:00:00Z' };
const tache = (id: number, titre: string, extra = {}) => ({ id, titre, note: null, dossier: { id: 9, libelle: '#3 Déclaration TVA', statut: 'ouvert' },
  assigne: { id: 12, nom: 'Awa Diallo', actif: true }, echeance: '2026-12-20', en_retard: true, fait: false, fait_le: null, fait_par: null, ...extra });
const MODELES = {
  prets: [
    { cle: 'pret:declaration-tva', nom: 'Déclaration de TVA', secteur: 'comptable', secteur_libelle: 'Comptabilité et fiscalité', description: 'Déclaration mensuelle pour un client.',
      taches: [{ titre: 'Collecter les factures d\'achat et de vente', jours: 0 }, { titre: 'Déposer la déclaration', jours: 10 }] },
    { cle: 'pret:dedouanement-import', nom: 'Dédouanement à l\'import', secteur: 'transit', secteur_libelle: 'Transit et douane', description: null,
      taches: [{ titre: 'Faire la déclaration en douane', jours: 1 }] },
  ],
  perso: [], secteurs: { comptable: 'Comptabilité et fiscalité', transit: 'Transit et douane' }, peut_personnaliser: false, max: 20,
};

test.describe('Bureau : tâches et modèles', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('fiche dossier : cocher, ajouter une tâche, compteur', async ({ page }) => {
    const envois: Record<string, unknown>[] = [];
    let cochee: unknown = null;
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/dossiers/9': { dossier: DOSSIER, ...CONTEXTE },
      'GET /api/bureau/taches': { taches: [tache(1, 'Relancer le client'), tache(2, 'Saisir les factures', { fait: true, fait_le: '2026-12-21T10:00:00Z', en_retard: false })],
        equipe: EQUIPE, moi: 1 },
      'PUT /api/bureau/taches/1/fait': (route) => {
        cochee = route.request().postDataJSON();
        return { message: 'Tâche faite.', tache: tache(1, 'Relancer le client', { fait: true, fait_le: '2026-12-25T10:00:00Z', en_retard: false }) };
      },
      'POST /api/bureau/taches': (route) => {
        envois.push(route.request().postDataJSON());
        return { statut: 201, corps: { message: 'Tâche ajoutée.', tache: tache(3, 'Appeler la banque', { assigne: { id: 1, nom: 'Kaloum Digital', actif: true }, echeance: null, en_retard: false }) } };
      },
    });
    await page.goto('/entreprisedashboard/bureau/dossiers/9');
    const bloc = page.locator('[data-test=taches-dossier]');
    await expect(bloc.locator('[data-test=tache]')).toHaveCount(2);
    await expect(bloc).toContainText('1 sur 2 faites');
    await expect(bloc.locator('[data-test=tache]').first()).toContainText('En retard');
    await bloc.getByRole('checkbox', { name: 'Relancer le client' }).check();
    await expect.poll(() => cochee).toEqual({ fait: true });
    await expect(bloc).toContainText('2 sur 2 faites');

    const form = bloc.locator('[data-test=formulaire-tache]');
    await form.getByPlaceholder('Nouvelle tâche').fill('Appeler la banque');
    await expect(form.locator('select')).toHaveValue(/1/);
    await form.getByRole('button', { name: 'Ajouter' }).click();
    await expect.poll(() => envois[0]).toMatchObject({ titre: 'Appeler la banque', dossier_id: 9, assigne_id: 1, echeance: null });
    await expect(bloc.locator('[data-test=tache]')).toHaveCount(3);
    await expect(form.getByPlaceholder('Nouvelle tâche')).toHaveValue('');
  });

  test('page Tâches : mes tâches par défaut, toute l\'équipe, cocher retire de la liste', async ({ page }) => {
    const appels: string[] = [];
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/taches': (route) => {
        appels.push(new URL(route.request().url()).search);
        return { taches: [tache(1, 'Relancer le client', { assigne: { id: 1, nom: 'Kaloum Digital', actif: true } }), tache(4, 'Tâche libre', { dossier: null })], equipe: EQUIPE, moi: 1 };
      },
      'PUT /api/bureau/taches/1/fait': { message: 'Tâche faite.', tache: tache(1, 'Relancer le client', { fait: true }) },
    });
    await page.goto('/entreprisedashboard/bureau/taches');
    await expect(page.getByRole('link', { name: 'Tâches' })).toHaveAttribute('aria-current', 'page');
    await expect.poll(() => appels[0]).toContain('assigne=moi');
    expect(appels[0]).toContain('etat=a_faire');
    const lignes = page.locator('[data-test=tache]');
    await expect(lignes).toHaveCount(2);
    await expect(lignes.first()).toContainText('Moi');
    await expect(lignes.first().getByRole('link', { name: '#3 Déclaration TVA' })).toBeVisible();

    await page.locator('label[for=qui-equipe]').click();
    await expect.poll(() => appels.at(-1)).not.toContain('assigne=');
    await page.locator('label[for=etat-fait]').click();
    await expect.poll(() => appels.at(-1)).toContain('etat=fait');

    // La tâche cochée quitte la liste : un simple clic (check() attendrait la case cochée)
    await page.getByRole('checkbox', { name: 'Relancer le client' }).click();
    await expect(lignes).toHaveCount(1);
  });

  test('Lecteur : coche seulement ses tâches, sans formulaire ni suppression', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': LECTEUR,
      'GET /api/bureau/taches': { taches: [tache(1, 'Ma tâche'), tache(2, 'Tâche d\'un autre', { assigne: { id: 1, nom: 'Kaloum Digital', actif: true } })], equipe: EQUIPE, moi: 12 },
    });
    await page.goto('/entreprisedashboard/bureau/taches');
    await expect(page.getByRole('checkbox', { name: 'Ma tâche' })).toBeEnabled();
    await expect(page.getByRole('checkbox', { name: 'Tâche d\'un autre' })).toBeDisabled();
    await expect(page.locator('[data-test=formulaire-tache]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Supprimer la tâche/ })).toHaveCount(0);
  });

  test('modèles : prêts par secteur, perso réservés aux pass', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/modeles': MODELES,
    });
    await page.goto('/entreprisedashboard/bureau/modeles');
    await expect(page.locator('[data-test=pass-requis]')).toContainText('pass Pro et Entreprise');
    await expect(page.getByRole('button', { name: 'Créer un modèle' })).toHaveCount(0);
    const prets = page.locator('[data-test=modeles-prets]');
    await expect(prets.getByRole('heading', { name: 'Transit et douane' })).toBeVisible();
    await expect(prets.locator('[data-test=modele-pret]')).toHaveCount(2);
    await prets.locator('[data-test=modele-pret]').first().getByRole('button', { name: '2 tâche(s)' }).click();
    await expect(prets.locator('ol li')).toHaveCount(2);
    await expect(prets.locator('ol li').nth(1)).toContainText('jour 10');
  });

  test('modèle personnalisé avec un pass : création', async ({ page }) => {
    let envoye: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/modeles': () => envoye
        ? { ...MODELES, peut_personnaliser: true, perso: [{ cle: 'perso:5', id: 5, nom: 'Crédit PME', secteur: null, secteur_libelle: null, description: null,
          taches: [{ titre: 'Collecter les pièces', jours: 0 }, { titre: 'Décision', jours: null }] }] }
        : { ...MODELES, peut_personnaliser: true },
      'POST /api/bureau/modeles': (route) => {
        envoye = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Modèle créé.', modele: {} } };
      },
    });
    await page.goto('/entreprisedashboard/bureau/modeles');
    await page.getByRole('button', { name: 'Créer un modèle' }).click();
    const form = page.locator('[data-test=formulaire-modele]');
    await form.getByLabel('Nom du modèle').fill('Crédit PME');
    await form.locator('#mo-t-0').fill('Collecter les pièces');
    await form.locator('#mo-t-1').fill('Décision');
    await form.getByRole('button', { name: 'Enregistrer le modèle' }).click();
    await expect.poll(() => envoye).toEqual({ nom: 'Crédit PME', description: null,
      taches: [{ titre: 'Collecter les pièces', jours: 0 }, { titre: 'Décision', jours: null }] });
    await expect(page.locator('[data-test=modele-perso]')).toContainText('Crédit PME');
  });

  test('nouveau dossier depuis un modèle prêt', async ({ page }) => {
    let envoye: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/dossiers': { dossiers: [], ...CONTEXTE },
      'GET /api/bureau/clients': { clients: [], types: [] },
      'GET /api/bureau/modeles': MODELES,
      'POST /api/bureau/dossiers': (route) => {
        envoye = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Dossier créé.', dossier: { ...DOSSIER, id: 10 } } };
      },
      'GET /api/bureau/dossiers/10': { dossier: { ...DOSSIER, id: 10 }, ...CONTEXTE },
    });
    await page.goto('/entreprisedashboard/bureau');
    await page.getByRole('button', { name: 'Nouveau dossier' }).click();
    const form = page.locator('[data-test=formulaire-dossier]');
    await form.getByLabel('Titre').fill('TVA de janvier');
    await form.getByLabel('Modèle').selectOption({ label: 'Déclaration de TVA' });
    await expect(form.locator('[data-test=apercu-modele]')).toHaveText('2 tâche(s) seront créées dans le dossier.');
    await form.getByRole('button', { name: 'Créer le dossier' }).click();
    await expect.poll(() => envoye).toMatchObject({ titre: 'TVA de janvier', modele: 'pret:declaration-tva' });
  });
});
