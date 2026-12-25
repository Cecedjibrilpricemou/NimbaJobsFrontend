import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 4.2 premium : rôles personnalisés (cases à cocher, suppression, pas plus de droits que les siens). */
const PERMISSIONS = [
  { valeur: 'offres', libelle: 'Publier et modifier les offres' },
  { valeur: 'candidatures', libelle: 'Voir les candidatures' },
  { valeur: 'decider', libelle: 'Décider (entretien, accepter, refuser, annuler une acceptation)' },
  { valeur: 'stages', libelle: 'Gérer les recrues et les stages' },
  { valeur: 'profil', libelle: 'Modifier le profil de l\'entreprise' },
  { valeur: 'membres', libelle: 'Gérer les membres et les rôles' },
  { valeur: 'abonnement', libelle: 'Gérer l\'abonnement et les paiements' },
];
const PRETS = [
  { valeur: 'administrateur', libelle: 'Administrateur', permissions: ['offres', 'candidatures', 'decider', 'stages', 'profil', 'membres'], personnalise: false, id: null, utilise_par: null },
  { valeur: 'recruteur', libelle: 'Recruteur', permissions: ['offres', 'candidatures', 'decider'], personnalise: false, id: null, utilise_par: null },
  { valeur: 'lecteur', libelle: 'Lecteur', permissions: ['candidatures'], personnalise: false, id: null, utilise_par: null },
];
const RH = { valeur: 'perso-3', libelle: 'Chargé RH', permissions: ['candidatures', 'decider', 'stages'], personnalise: true, id: 3, utilise_par: 0 };
const liste = (roles: unknown[]) => ({
  membres: [], proprietaire: { email: 'entreprise@exemple.test' }, limite: 5, places_utilisees: 0, formule: 'pro',
  roles: [...PRETS, ...roles], permissions: PERMISSIONS, max_roles: 10,
});
const PROPRIETAIRE = { proprietaire: true, role: 'proprietaire', libelle_role: 'Propriétaire', permissions: PERMISSIONS.map((p) => p.valeur), lecture_seule: false, entreprise: 'Kaloum Digital' };

test.describe('Rôles personnalisés', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('créer un rôle : « Décider » coche aussi « Voir les candidatures »', async ({ page }) => {
    let envoye: { nom: string; permissions: string[] } | null = null;
    await simuler(page, {
      'GET /api/entreprise/me/droits': PROPRIETAIRE,
      'GET /api/entreprise/me/membres': liste([]),
      'POST /api/entreprise/me/roles': (route) => {
        envoye = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Rôle « Chargé RH » créé.', ...liste([RH]) } };
      },
    });
    await page.goto('/entreprisedashboard/membres');
    const roles = page.locator('[data-test=roles]');
    await expect(roles.locator('[data-test=role-pret]')).toHaveCount(3);
    await roles.getByRole('button', { name: 'Créer un rôle' }).click();
    const form = page.locator('[data-test=formulaire-role]');
    await form.getByLabel('Nom du rôle').fill('Chargé RH');
    await form.getByLabel('Décider', { exact: false }).check();
    await expect(form.getByLabel('Voir les candidatures')).toBeChecked();
    await expect(form.getByLabel('Voir les candidatures')).toBeDisabled();
    await form.getByLabel('Gérer les recrues et les stages').check();
    await form.getByRole('button', { name: 'Enregistrer le rôle' }).click();
    await expect.poll(() => envoye).toEqual({ nom: 'Chargé RH', permissions: ['candidatures', 'decider', 'stages'] });
    await expect(roles.locator('[data-test=role-perso]')).toContainText('Chargé RH');
    // Le nouveau rôle est proposé à l'invitation
    await expect(page.locator('#m-role option', { hasText: 'Chargé RH' })).toHaveCount(1);
  });

  test('supprimer : bouton bloqué tant que le rôle est donné, sinon après confirmation', async ({ page }) => {
    let supprime = false;
    await simuler(page, {
      'GET /api/entreprise/me/droits': PROPRIETAIRE,
      'GET /api/entreprise/me/membres': liste([{ ...RH, utilise_par: 2 }, { ...RH, valeur: 'perso-4', id: 4, libelle: 'Stagiaires', permissions: ['stages'] }]),
      'DELETE /api/entreprise/me/roles/4': () => { supprime = true; return { message: 'Rôle « Stagiaires » supprimé.', ...liste([{ ...RH, utilise_par: 2 }]) }; },
    });
    await page.goto('/entreprisedashboard/membres');
    const rh = page.locator('[data-test=role-perso]', { hasText: 'Chargé RH' });
    await expect(rh.getByRole('button', { name: 'Supprimer' })).toBeDisabled();
    await expect(rh).toContainText('changez d\'abord le rôle des personnes');
    await page.locator('[data-test=role-perso]', { hasText: 'Stagiaires' }).getByRole('button', { name: 'Supprimer' }).click();
    await page.locator('app-confirmation').getByRole('button', { name: 'Supprimer' }).click();
    await expect.poll(() => supprime).toBe(true);
    await expect(page.locator('[data-test=role-perso]')).toHaveCount(1);
  });

  test('membre gestionnaire : pas de case « abonnement », rôles trop larges non proposés', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': { proprietaire: false, role: 'perso-5', libelle_role: 'Équipe', permissions: ['candidatures', 'membres'], lecture_seule: false, entreprise: 'Kaloum Digital' },
      'GET /api/entreprise/me/membres': liste([{ ...RH, valeur: 'perso-5', id: 5, libelle: 'Équipe', permissions: ['candidatures', 'membres'], utilise_par: 1 }, RH]),
    });
    await page.goto('/entreprisedashboard/membres');
    // Invitation : seuls les rôles dans ses droits sont proposés
    await expect(page.locator('#m-role')).toHaveValue('lecteur');
    await expect(page.locator('#m-role option', { hasText: 'Recruteur' })).toBeDisabled();
    await expect(page.locator('#m-role option', { hasText: 'Chargé RH' })).toBeDisabled();
    // Le rôle « Chargé RH » (plus large) ne peut pas être modifié par ce membre
    await expect(page.locator('[data-test=role-perso]', { hasText: 'Chargé RH' }).getByRole('button', { name: 'Modifier' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Créer un rôle' }).click();
    const form = page.locator('[data-test=formulaire-role]');
    await expect(form.getByLabel('Gérer l\'abonnement et les paiements', { exact: false })).toBeDisabled();
    await expect(form).toContainText('réservé au propriétaire');
    await expect(form.getByLabel('Publier et modifier les offres', { exact: false })).toBeDisabled();
    await expect(form.getByLabel('Voir les candidatures')).toBeEnabled();
  });
});

test('admin : rôles personnalisés sur la fiche entreprise', async ({ page }) => {
  await connecter(page, 'admin');
  await simuler(page, {
    'GET /api/admin/entreprises/5/dossier': {
      entreprise: { id: 3, nom_entreprise: 'Kaloum SARL', statut: 'valider', localisation: 'Conakry', forme_juridique: 'sarl', secteur_activite: 'Informatique' },
      compte: { email: 'entreprise@exemple.test', email_verifie: true, inscrit_le: '2026-10-01T08:00:00Z' },
      formes: { sarl: 'SARL' }, pieces: [], champs_manquants: [], modifiable: false, historique: [],
    },
    'GET /api/admin/entreprises/5/membres': liste([{ ...RH, utilise_par: 1 }]),
  });
  await page.goto('/admin/entreprises/5');
  const roles = page.locator('[data-test=roles-admin]');
  await roles.locator('summary').click();
  await expect(roles).toContainText('Chargé RH');
  await expect(roles).toContainText('Gérer les recrues et les stages');
});
