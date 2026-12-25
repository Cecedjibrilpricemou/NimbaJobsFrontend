import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 8.2 premium : documents des dossiers (versions, corbeille, lien client) et page de dépôt publique. */
const TOUTES = ['offres', 'candidatures', 'decider', 'stages', 'profil', 'membres', 'abonnement', 'historique', 'bureau', 'bureau_gerer'];
const droits = (permissions: string[], extra = {}) => ({
  proprietaire: true, role: 'proprietaire', libelle_role: 'Propriétaire', permissions, lecture_seule: false, entreprise: 'Kaloum', ...extra,
});
const LECTEUR = droits(['candidatures', 'bureau'], { proprietaire: false, role: 'lecteur', libelle_role: 'Lecteur' });
const CONTEXTE = { statuts: { ouvert: 'Ouvert', en_attente: 'En attente', termine: 'Terminé', archive: 'Archivé' },
  equipe: [{ id: 1, nom: 'Kaloum Digital', role: 'Propriétaire' }], limite: 10, en_cours: 1, moi: 1 };
const DOSSIER = { id: 9, numero: 3, titre: 'Déclaration TVA', statut: 'ouvert', client: { id: 4, nom: 'Boutique Kaloum' }, responsable: null,
  echeance: null, en_retard: false, termine_le: null, modifie_le: null, description: null, client_detail: null, cree_le: '2026-12-10T08:00:00Z' };
const version = (numero: number, extra = {}) => ({ numero, taille: 250_000, par_client: false, ajoute_par: 'Kaloum Digital', ajoute_le: '2026-12-20T09:00:00Z', ...extra });
const RELEVE = { id: 31, nom: 'releve.pdf', version: 2, taille: 250_000, par_client: false, ajoute_par: 'Kaloum Digital', modifie_le: '2026-12-20T09:00:00Z',
  corbeille_le: null, versions: [version(2), version(1)] };
const FACTURE = { id: 32, nom: 'facture.png', version: 1, taille: 80_000, par_client: true, ajoute_par: 'Client', modifie_le: '2026-12-21T09:00:00Z',
  corbeille_le: null, versions: [version(1, { par_client: true, ajoute_par: 'Client' })] };
const STOCKAGE = { utilise: 5 * 1024 * 1024, limite: 200 * 1024 * 1024 };
const documents = (docs: unknown[], extra = {}) => ({ documents: docs, stockage: STOCKAGE, lien_depot: null, proprietaire: true, ...extra });
const JETON = 'a'.repeat(48);

test.describe('Bureau : documents', () => {
  test('fiche dossier : liste, versions, ajout, refus du format, corbeille', async ({ page }) => {
    await connecter(page, 'entreprise');
    let envoi = '';
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/dossiers/9': { dossier: DOSSIER, ...CONTEXTE },
      'GET /api/bureau/dossiers/9/documents': documents([RELEVE, FACTURE]),
      'POST /api/bureau/dossiers/9/documents': (route) => {
        envoi = route.request().postData() ?? '';
        return { statut: 201, corps: { message: 'Document ajouté.', stockage: STOCKAGE,
          document: { ...RELEVE, id: 33, nom: 'bilan.xlsx', version: 1, versions: [version(1)] } } };
      },
      'PUT /api/bureau/documents/32/corbeille': { message: 'Document mis à la corbeille.' },
    });
    await page.goto('/entreprisedashboard/bureau/dossiers/9');
    const bloc = page.locator('[data-test=documents]');
    await expect(bloc.locator('[data-test=document]')).toHaveCount(2);
    await expect(bloc.locator('[data-test=document]').first()).toContainText('Version 2');
    await expect(bloc.locator('[data-test=document]').nth(1)).toContainText('Déposé par le client');
    await expect(bloc.locator('[data-test=stockage]')).toHaveText('5,0 Mo utilisés sur 200 Mo');

    await bloc.getByRole('button', { name: 'Voir les versions' }).click();
    await expect(bloc.locator('[data-test=versions] li')).toHaveCount(2);

    // Format refusé avant l'envoi, puis un fichier accepté
    await bloc.locator('[data-test=choisir-fichiers]').setInputFiles([
      { name: 'outil.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('x') },
      { name: 'bilan.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from('contenu') },
    ]);
    await expect(bloc.getByRole('alert')).toContainText('outil.exe : Formats acceptés');
    await expect(bloc.locator('[data-test=document]')).toHaveCount(3);
    await expect(bloc.locator('[data-test=document]').first()).toContainText('bilan.xlsx');
    expect(envoi).toContain('filename="bilan.xlsx"');
    expect(envoi).not.toContain('outil.exe');

    await bloc.locator('[data-test=document]', { hasText: 'facture.png' }).getByRole('button', { name: 'Mettre à la corbeille' }).click();
    await expect(bloc.locator('[data-test=document]')).toHaveCount(2);
  });

  test('lien de dépôt : création, adresse montrée une fois, désactivation', async ({ page }) => {
    await connecter(page, 'entreprise');
    let desactive = false;
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/dossiers/9': { dossier: DOSSIER, ...CONTEXTE },
      'GET /api/bureau/dossiers/9/documents': documents([]),
      'POST /api/bureau/dossiers/9/lien-depot': { statut: 201, corps: { message: 'Lien créé. Envoyez-le à votre client : il est valable 7 jours.',
        url: `http://localhost:4200/depot/${JETON}`, lien_depot: { expire_le: '2027-01-01T10:00:00Z', depots: 0, max: 20 } } },
      'DELETE /api/bureau/dossiers/9/lien-depot': () => { desactive = true; return { message: 'Lien désactivé : le client ne peut plus déposer de documents.' }; },
    });
    await page.goto('/entreprisedashboard/bureau/dossiers/9');
    const lien = page.locator('[data-test=lien-depot]');
    await expect(page.getByText('Aucun document dans ce dossier.')).toBeVisible();
    await lien.getByRole('button', { name: 'Créer un lien pour le client' }).click();
    await expect(lien.locator('[data-test=url-depot]')).toHaveValue(`http://localhost:4200/depot/${JETON}`);
    await lien.getByRole('button', { name: 'Désactiver le lien' }).click();
    await expect.poll(() => desactive).toBe(true);
    await expect(lien.getByRole('button', { name: 'Créer un lien pour le client' })).toBeVisible();
  });

  test('lien déjà actif : date et fichiers reçus, sans l\'adresse', async ({ page }) => {
    await connecter(page, 'entreprise');
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/dossiers/9': { dossier: DOSSIER, ...CONTEXTE },
      'GET /api/bureau/dossiers/9/documents': documents([FACTURE], { lien_depot: { expire_le: '2027-01-01T10:00:00Z', depots: 2, max: 20 } }),
    });
    await page.goto('/entreprisedashboard/bureau/dossiers/9');
    const lien = page.locator('[data-test=lien-depot]');
    await expect(lien).toContainText('Un lien est actif jusqu');
    await expect(lien).toContainText('2 fichier(s) reçu(s).');
    await expect(lien.locator('[data-test=url-depot]')).toHaveCount(0);
    await expect(lien.getByRole('button', { name: 'Créer un nouveau lien' })).toBeVisible();
  });

  test('Lecteur : télécharge, mais ni ajout, ni corbeille, ni lien', async ({ page }) => {
    await connecter(page, 'entreprise');
    await simuler(page, {
      'GET /api/entreprise/me/droits': LECTEUR,
      'GET /api/bureau/dossiers/9': { dossier: DOSSIER, ...CONTEXTE },
      'GET /api/bureau/dossiers/9/documents': documents([RELEVE], { proprietaire: false }),
      'GET /api/bureau/documents/31/telecharger': { contenu: 'pdf' },
    });
    await page.goto('/entreprisedashboard/bureau/dossiers/9');
    const bloc = page.locator('[data-test=documents]');
    await expect(bloc.locator('[data-test=document]')).toHaveCount(1);
    await expect(bloc.locator('[data-test=choisir-fichiers]')).toHaveCount(0);
    await expect(bloc.getByRole('button', { name: 'Mettre à la corbeille' })).toHaveCount(0);
    await expect(page.locator('[data-test=lien-depot]')).toHaveCount(0);
    const telechargement = page.waitForEvent('download');
    await bloc.getByRole('button', { name: 'Télécharger', exact: true }).click();
    expect((await telechargement).suggestedFilename()).toBe('releve.pdf');
  });

  test('corbeille : restaurer, et suppression définitive par le propriétaire', async ({ page }) => {
    await connecter(page, 'entreprise');
    let supprime = false;
    const dansCorbeille = (d: typeof RELEVE) => ({ ...d, corbeille_le: '2026-12-24T09:00:00Z', mis_par: 'Kaloum Digital', taille_totale: 500_000,
      dossier: { id: 9, libelle: '#3 Déclaration TVA' } });
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/corbeille': { documents: [dansCorbeille(RELEVE), dansCorbeille(FACTURE)], stockage: STOCKAGE, proprietaire: true },
      'PUT /api/bureau/documents/31/restaurer': { message: 'Document remis dans son dossier.' },
      'DELETE /api/bureau/documents/32': () => { supprime = true; return { message: 'Document supprimé pour de bon.', stockage: STOCKAGE }; },
    });
    await page.goto('/entreprisedashboard/bureau/corbeille');
    await expect(page.getByRole('link', { name: 'Corbeille' })).toHaveAttribute('aria-current', 'page');
    const lignes = page.locator('[data-test=document-corbeille]');
    await expect(lignes).toHaveCount(2);
    await expect(lignes.first()).toContainText('#3 Déclaration TVA');
    await lignes.first().getByRole('button', { name: 'Restaurer' }).click();
    await expect(lignes).toHaveCount(1);
    await lignes.first().getByRole('button', { name: /Supprimer pour de bon/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Supprimer pour de bon' }).click();
    await expect.poll(() => supprime).toBe(true);
    await expect(page.getByText('La corbeille est vide.')).toBeVisible();
  });

  test('corbeille : un membre ne voit pas la suppression définitive', async ({ page }) => {
    await connecter(page, 'entreprise');
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES, { proprietaire: false, role: 'administrateur', libelle_role: 'Administrateur' }),
      'GET /api/bureau/corbeille': { documents: [{ ...RELEVE, corbeille_le: '2026-12-24T09:00:00Z', dossier: { id: 9, libelle: '#3 Déclaration TVA' } }],
        stockage: STOCKAGE, proprietaire: false },
    });
    await page.goto('/entreprisedashboard/bureau/corbeille');
    await expect(page.getByRole('button', { name: 'Restaurer' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Supprimer pour de bon/ })).toHaveCount(0);
  });
});

test.describe('Dépôt client (sans compte)', () => {
  test('le client envoie ses fichiers et voit la liste de ses envois', async ({ page }) => {
    const envois: string[] = [];
    await simuler(page, {
      [`GET /api/public/depot/${JETON}`]: { entreprise: 'Cabinet Kaloum', client: 'Boutique Kaloum', expire_le: '2027-01-01T10:00:00Z', restants: 20,
        formats: 'PDF, JPG, PNG, Word, Excel', taille_max_mo: 10 },
      [`POST /api/public/depot/${JETON}`]: (route) => {
        const nom = /filename="([^"]+)"/.exec(route.request().postData() ?? '')?.[1] ?? '';
        envois.push(nom);
        return { statut: 201, corps: { message: 'Fichier envoyé.', fichier: { nom, taille: 120_000 }, restants: 20 - envois.length } };
      },
    });
    await page.goto(`/depot/${JETON}`);
    await expect(page.getByRole('heading', { name: 'Documents pour Cabinet Kaloum' })).toBeVisible();
    await expect(page.getByText('Dossier de Boutique Kaloum')).toBeVisible();
    await page.locator('[data-test=fichiers-client]').setInputFiles([
      { name: 'facture.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
      { name: 'recu.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('jpg') },
    ]);
    await expect(page.locator('[data-test=fichier-envoye]')).toHaveCount(2);
    expect(envois).toEqual(['facture.pdf', 'recu.jpg']);
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow');
  });

  test('lien expiré : message clair', async ({ page }) => {
    await simuler(page, { [`GET /api/public/depot/${JETON}`]: { statut: 404, corps: { message: 'Ce lien n\'est plus valable.' } } });
    await page.goto(`/depot/${JETON}`);
    await expect(page.getByRole('heading', { name: 'Lien plus valable' })).toBeVisible();
    await expect(page.locator('[data-test=fichiers-client]')).toHaveCount(0);
  });
});
