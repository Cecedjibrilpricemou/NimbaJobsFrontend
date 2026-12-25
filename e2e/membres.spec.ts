import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 4.1 premium : membres et rôles (invitation, droits, retrait). */
const ROLES = [
  { valeur: 'administrateur', libelle: 'Administrateur', permissions: ['offres', 'candidatures', 'decider', 'stages', 'profil', 'membres'] },
  { valeur: 'recruteur', libelle: 'Recruteur', permissions: ['offres', 'candidatures', 'decider'] },
  { valeur: 'lecteur', libelle: 'Lecteur', permissions: ['candidatures'] },
];
const PERMISSIONS = [
  { valeur: 'offres', libelle: 'Publier et modifier les offres' },
  { valeur: 'candidatures', libelle: 'Voir les candidatures' },
  { valeur: 'decider', libelle: 'Décider (entretien, accepter, refuser, annuler une acceptation)' },
  { valeur: 'stages', libelle: 'Gérer les recrues et les stages' },
  { valeur: 'profil', libelle: 'Modifier le profil de l\'entreprise' },
  { valeur: 'membres', libelle: 'Gérer les membres et les rôles' },
  { valeur: 'abonnement', libelle: 'Gérer l\'abonnement et les paiements' },
];
const AWA = {
  id: 7, email: 'awa@exemple.test', prenom: 'Awa', nom: 'Camara', role: 'recruteur', libelle_role: 'Recruteur', statut: 'actif',
  lecture_seule: false, lecture_seule_choisie: false, invite_le: '2026-12-20T10:00:00Z', jeton_expire_le: null,
  accepte_le: '2026-12-21T10:00:00Z', retire_le: null, dernier_acces_le: '2026-12-24T15:30:00Z',
};
const liste = (membres: unknown[], places = membres.length, limite = 5) => ({
  membres, proprietaire: { email: 'entreprise@exemple.test' }, limite, places_utilisees: places, formule: 'pro', roles: ROLES, permissions: PERMISSIONS,
});
const DROITS_PROPRIETAIRE = { proprietaire: true, role: 'proprietaire', libelle_role: 'Propriétaire', permissions: PERMISSIONS.map((p) => p.valeur), lecture_seule: false, entreprise: 'Kaloum Digital' };

test.describe('Page Membres', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('inviter un membre, puis le retirer après confirmation', async ({ page }) => {
    let membres: unknown[] = [AWA];
    let invite: Record<string, string> | null = null;
    await simuler(page, {
      'GET /api/entreprise/me/droits': DROITS_PROPRIETAIRE,
      'GET /api/entreprise/me/membres': () => liste(membres),
      'POST /api/entreprise/me/membres': (route) => {
        invite = route.request().postDataJSON();
        membres = [AWA, { ...AWA, id: 8, email: 'ibrahima@exemple.test', prenom: 'Ibrahima', nom: 'Diallo', role: 'lecteur', libelle_role: 'Lecteur',
          statut: 'invite', accepte_le: null, dernier_acces_le: null, jeton_expire_le: '2027-01-01T10:00:00Z' }];
        return { statut: 201, corps: { message: 'Invitation envoyée à ibrahima@exemple.test.', ...liste(membres) } };
      },
      'POST /api/entreprise/me/membres/7/retirer': () => {
        membres = [{ ...AWA, statut: 'retire', retire_le: '2026-12-25T09:00:00Z' }];
        return { message: 'Awa Camara n\'a plus accès à votre espace.', ...liste(membres, 0) };
      },
    });
    await page.goto('/entreprisedashboard/membres');
    await expect(page.getByRole('link', { name: 'Membres' })).toBeVisible();
    await expect(page.locator('[data-test=places-membres]')).toContainText('1 / 5');
    await expect(page.locator('[data-test=membre]')).toHaveCount(1);

    await page.getByLabel('Prénom').fill('Ibrahima');
    await page.getByLabel('Nom', { exact: true }).fill('Diallo');
    await page.getByLabel('Email').fill('ibrahima@exemple.test');
    await page.locator('#m-role').selectOption('lecteur');
    await page.getByRole('button', { name: 'Envoyer l\'invitation' }).click();
    await expect.poll(() => invite).toEqual({ email: 'ibrahima@exemple.test', prenom: 'Ibrahima', nom: 'Diallo', role: 'lecteur' });
    const ligne = page.locator('[data-test=membre]', { hasText: 'Ibrahima' });
    await expect(ligne).toContainText('Invitation envoyée');
    await expect(ligne.getByRole('button', { name: 'Renvoyer l\'invitation' })).toBeVisible();

    await page.locator('[data-test=membre]', { hasText: 'Awa' }).getByRole('button', { name: 'Retirer' }).click();
    await expect(page.getByText('n\'aura plus accès à votre espace, tout de suite', { exact: false })).toBeVisible();
    await page.locator('app-confirmation').getByRole('button', { name: 'Retirer' }).click();
    await expect(page.locator('[data-test=membre]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Voir les membres retirés (1)' }).click();
    await expect(page.locator('[data-test=membre]', { hasText: 'Awa' })).toContainText('Retiré');
  });

  test('places pleines : pas de formulaire, lien vers l\'abonnement', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': DROITS_PROPRIETAIRE,
      'GET /api/entreprise/me/membres': liste([AWA], 1, 1),
    });
    await page.goto('/entreprisedashboard/membres');
    await expect(page.getByText('Toutes les places de votre formule sont prises.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Envoyer l\'invitation' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Prendre un pass pour inviter plus de personnes' })).toBeVisible();
  });

  test('lecteur : menu réduit, bandeau lecture seule absent, pas de bouton publier', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': { proprietaire: false, role: 'lecteur', libelle_role: 'Lecteur', permissions: ['candidatures'], lecture_seule: false, entreprise: 'Kaloum Digital' },
      'GET /api/entreprise/me/offres': [],
    });
    await page.goto('/entreprisedashboard/offre');
    await expect(page.getByRole('link', { name: 'Membres' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Publier une offre' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Abonnement' })).toHaveCount(0);
  });

  test('membre en lecture seule : bandeau affiché', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': { proprietaire: false, role: 'recruteur', libelle_role: 'Recruteur', permissions: ['offres', 'candidatures', 'decider'], lecture_seule: true, entreprise: 'Kaloum Digital' },
      'GET /api/entreprise/me/offres': [],
    });
    await page.goto('/entreprisedashboard/offre');
    await expect(page.getByText('Votre accès est en lecture seule', { exact: false })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Publier une offre' })).toHaveCount(0);
  });

  test('accès retiré : la session se ferme tout de suite', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': { statut: 403, corps: { message: 'Votre accès à l\'espace de cette entreprise a été retiré.', acces_retire: true } },
      'GET /api/entreprise/me/offres': { statut: 403, corps: { message: 'Votre accès à l\'espace de cette entreprise a été retiré.', acces_retire: true } },
    });
    await page.goto('/entreprisedashboard/offre');
    await expect(page).toHaveURL(/\/pro\/connexion/);
  });
});

test.describe('Lien d\'invitation', () => {
  const JETON = 'a'.repeat(48);
  const INVITATION = { entreprise: 'Kaloum Digital', email: 'ibrahima@exemple.test', prenom: 'Ibrahima', nom: 'Diallo',
    libelle_role: 'Lecteur', expire_le: '2027-01-01T10:00:00Z', compte_existant: false };

  test('choisir son mot de passe puis aller à la connexion pro', async ({ page }) => {
    let corps: Record<string, unknown> | null = null;
    await simuler(page, {
      [`GET /api/public/invitations/${JETON}`]: INVITATION,
      [`POST /api/public/invitations/${JETON}`]: (route) => {
        corps = route.request().postDataJSON();
        return { message: 'Bienvenue chez Kaloum Digital : connectez-vous.', email: 'ibrahima@exemple.test' };
      },
    });
    await page.goto(`/invitation/${JETON}`);
    await expect(page.getByRole('heading', { name: 'Invitation de Kaloum Digital' })).toBeVisible();
    await expect(page.getByText('votre rôle sera', { exact: false })).toContainText('Lecteur');
    // Sans conditions acceptées : rien n'est envoyé
    const mdp = `Mdp-${Math.random().toString(36).slice(2, 10)}`;
    await page.getByLabel('Choisissez un mot de passe').fill(mdp);
    await page.getByLabel('Confirmation').fill(mdp);
    await page.getByRole('button', { name: 'Accepter l\'invitation' }).click();
    await expect(page.getByText('Cochez la case pour créer votre compte.')).toBeVisible();
    expect(corps).toBeNull();
    await page.locator('.auth-case input').check();
    await page.getByRole('button', { name: 'Accepter l\'invitation' }).click();
    await expect(page).toHaveURL(/\/pro\/connexion\?email=ibrahima/);
    expect(corps).toEqual({ password: mdp, password_confirmation: mdp, cgu: true });
  });

  test('lien expiré : message clair', async ({ page }) => {
    await simuler(page, { [`GET /api/public/invitations/${JETON}`]: { statut: 410, corps: { message: 'Invitation plus valable.' } } });
    await page.goto(`/invitation/${JETON}`);
    await expect(page.getByRole('heading', { name: 'Invitation plus valable' })).toBeVisible();
  });
});

test('admin : fiche entreprise, couper l\'accès d\'un membre avec un motif', async ({ page }) => {
  await connecter(page, 'admin');
  let motif = '';
  const inconnus = await simuler(page, {
    'GET /api/admin/entreprises/5/dossier': {
      entreprise: { id: 3, nom_entreprise: 'Kaloum SARL', statut: 'valider', localisation: 'Conakry', forme_juridique: 'sarl', secteur_activite: 'Informatique' },
      compte: { email: 'entreprise@exemple.test', email_verifie: true, inscrit_le: '2026-10-01T08:00:00Z' },
      formes: { sarl: 'SARL' }, pieces: [], champs_manquants: [], modifiable: false, historique: [],
    },
    'GET /api/admin/entreprises/5/membres': liste([AWA]),
    'POST /api/admin/membres/7/retirer': (route) => {
      motif = route.request().postDataJSON().motif;
      return { message: 'Accès de Awa Camara coupé.', ...liste([{ ...AWA, statut: 'retire' }], 0) };
    },
  });
  await page.goto('/admin/entreprises/5');
  const bloc = page.locator('[data-test=fiche-membres]');
  await expect(bloc.locator('[data-test=membre-admin]')).toContainText('Awa Camara');
  await bloc.getByRole('button', { name: 'Couper l\'accès' }).click();
  await bloc.getByLabel('Motif (envoyé au membre)').fill('Compte partagé avec une autre personne');
  await bloc.getByRole('button', { name: 'Couper l\'accès' }).click();
  await expect.poll(() => motif).toBe('Compte partagé avec une autre personne');
  await expect(bloc.locator('[data-test=membre-admin]')).toContainText('Retiré');
  expect(inconnus.filter((c) => c.includes('membres'))).toEqual([]);
});
