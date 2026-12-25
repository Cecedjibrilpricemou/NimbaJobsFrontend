import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 9 premium : passation au départ d'un membre, absences avec remplaçant, tableau du patron. */
const TOUTES = ['offres', 'candidatures', 'decider', 'stages', 'profil', 'membres', 'abonnement', 'historique', 'bureau', 'bureau_gerer'];
const droits = (permissions: string[], extra = {}) => ({
  proprietaire: true, role: 'proprietaire', libelle_role: 'Propriétaire', permissions, lecture_seule: false, entreprise: 'Kaloum', ...extra,
});
const LECTEUR = droits(['candidatures', 'bureau'], { proprietaire: false, role: 'lecteur', libelle_role: 'Lecteur' });
const EQUIPE = [
  { id: 1, nom: 'Kaloum Digital', role: 'Propriétaire', absent_jusqu_au: null },
  { id: 12, nom: 'Awa Diallo', role: 'Lecteur', absent_jusqu_au: '2027-01-05' },
  { id: 13, nom: 'Moussa Bah', role: 'Recruteur', absent_jusqu_au: null },
];
const MOTIFS = { conge: 'Congé', maladie: 'Maladie', mission: 'Mission', formation: 'Formation', autre: 'Autre' };
const absence = (id: number, user: { id: number; nom: string }, extra = {}) => ({
  id, personne: user, du: '2026-12-22', au: '2027-01-05', motif: 'conge', note: null, remplacant: null, en_cours: true, passee: false, ...extra,
});
const personne = (id: number, nom: string, part: number, extra = {}) => ({
  id, nom, role: 'Recruteur', dossiers_en_cours: 0, dossiers_en_retard: 0, taches_a_faire: 0, taches_en_retard: 0, clients_seul: 0, part, absence: null, ...extra,
});
const TABLEAU = {
  totaux: { dossiers_en_cours: 8, dossiers_en_retard: 2, dossiers_sans_responsable: 1, taches_a_faire: 4, taches_en_retard: 0, taches_sans_personne: 0, clients: 6, absents_aujourdhui: 1 },
  personnes: [
    personne(13, 'Moussa Bah', 75, { dossiers_en_cours: 6, taches_a_faire: 3, dossiers_en_retard: 2, clients_seul: 4 }),
    personne(12, 'Awa Diallo', 17, { taches_a_faire: 1, dossiers_en_cours: 1, absence: { du: '2026-12-22', au: '2027-01-05', remplacant: 'Moussa Bah' } }),
    personne(1, 'Kaloum Digital', 0, { role: 'Propriétaire' }),
  ],
  dependance: { score: 75, niveau: 'fort', personne: { id: 13, nom: 'Moussa Bah' }, clients_seul: 4 },
};

const MOUSSA = {
  id: 7, email: 'moussa@exemple.test', prenom: 'Moussa', nom: 'Bah', role: 'recruteur', libelle_role: 'Recruteur', statut: 'actif',
  lecture_seule: false, lecture_seule_choisie: false, invite_le: '2026-12-20T10:00:00Z', jeton_expire_le: null,
  accepte_le: '2026-12-21T10:00:00Z', retire_le: null, dernier_acces_le: '2026-12-24T15:30:00Z',
};
const liste = (membres: unknown[]) => ({
  membres, proprietaire: { email: 'entreprise@exemple.test' }, limite: 5, places_utilisees: membres.length, formule: 'pro',
  roles: [{ valeur: 'recruteur', libelle: 'Recruteur', permissions: ['offres'], personnalise: false, id: null, utilise_par: null }], max_roles: 5,
  permissions: [{ valeur: 'offres', libelle: 'Publier et modifier les offres' }],
});

test.describe('Départs et absences', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('retirer un membre : choisir qui reprend ses dossiers et tâches', async ({ page }) => {
    let membres: unknown[] = [MOUSSA];
    const envois: unknown[] = [];
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/entreprise/me/membres': () => liste(membres),
      'GET /api/entreprise/me/membres/7/passation': { a_reprendre: { dossiers: 2, taches: 3 }, equipe: EQUIPE.filter((p) => p.id !== 13) },
      'POST /api/entreprise/me/membres/7/retirer': (route) => {
        envois.push(route.request().postDataJSON());
        membres = [{ ...MOUSSA, statut: 'retire', retire_le: '2026-12-25T09:00:00Z' }];
        return { message: 'Moussa Bah n\'a plus accès à votre espace.', ...liste(membres) };
      },
    });
    await page.goto('/entreprisedashboard/membres');
    await page.locator('[data-test=membre]', { hasText: 'Moussa' }).getByRole('button', { name: 'Retirer' }).click();
    const bloc = page.locator('[data-test=passation]');
    await expect(bloc).toContainText('2 dossiers en cours et 3 tâches à faire');
    await expect(bloc.locator('option', { hasText: 'Awa Diallo' })).toContainText('en absence jusqu\'au');

    // Sans choix : message, rien n'est envoyé
    await page.locator('app-confirmation').getByRole('button', { name: 'Retirer' }).click();
    await expect(bloc.getByRole('alert')).toContainText('Choisissez qui reprend');
    expect(envois).toHaveLength(0);

    await bloc.getByLabel('Qui reprend ses dossiers et ses tâches ?').selectOption('1');
    await page.locator('app-confirmation').getByRole('button', { name: 'Retirer' }).click();
    await expect.poll(() => envois[0]).toEqual({ reprendre_par: 1 });
    await expect(page.locator('[data-test=membre]')).toHaveCount(0);
  });

  test('passation demandée par l\'API : la fenêtre reste ouverte avec le choix', async ({ page }) => {
    let passation = { a_reprendre: { dossiers: 0, taches: 0 }, equipe: EQUIPE.filter((p) => p.id !== 13) };
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/entreprise/me/membres': liste([MOUSSA]),
      'GET /api/entreprise/me/membres/7/passation': () => passation,
      'POST /api/entreprise/me/membres/7/retirer': () => {
        passation = { ...passation, a_reprendre: { dossiers: 1, taches: 0 } };
        return { statut: 422, corps: { code: 'passation_requise', a_reprendre: { dossiers: 1, taches: 0 },
          message: 'Choisissez qui reprend ses dossiers en cours et ses tâches avant de retirer cette personne.' } };
      },
    });
    await page.goto('/entreprisedashboard/membres');
    await page.locator('[data-test=membre]', { hasText: 'Moussa' }).getByRole('button', { name: 'Retirer' }).click();
    await expect(page.locator('[data-test=passation]')).toHaveCount(0);
    await page.locator('app-confirmation').getByRole('button', { name: 'Retirer' }).click();
    await expect(page.locator('[data-test=passation]')).toContainText('1 dossiers en cours');
    await expect(page.locator('[data-test=passation]').getByRole('alert')).toContainText('avant de retirer cette personne');
  });

  test('onglet Équipe (propriétaire) : dépendance, charge, déclarer et annuler une absence', async ({ page }) => {
    let absences = [absence(5, { id: 12, nom: 'Awa Diallo' }, { remplacant: { id: 13, nom: 'Moussa Bah' } })];
    const envois: Record<string, unknown>[] = [];
    let annulee = false;
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/bureau/tableau': TABLEAU,
      'GET /api/bureau/absences': () => ({ absences, motifs: MOTIFS, equipe: EQUIPE, moi: 1, pour_tous: true }),
      'POST /api/bureau/absences': (route) => {
        const corps = route.request().postDataJSON();
        envois.push(corps);
        const a = absence(6, { id: 13, nom: 'Moussa Bah' }, { du: corps.du, au: corps.au, motif: corps.motif, en_cours: false, remplacant: { id: 1, nom: 'Kaloum Digital' } });
        absences = [...absences, a];
        return { statut: 201, corps: { message: 'Absence enregistrée.', absence: a } };
      },
      'DELETE /api/bureau/absences/5': () => { annulee = true; return { message: 'Absence annulée.' }; },
    });
    await page.goto('/entreprisedashboard/bureau/equipe');
    await expect(page.getByRole('link', { name: 'Équipe' })).toHaveAttribute('aria-current', 'page');
    const alerte = page.locator('[data-test=dependance]');
    await expect(alerte).toContainText('Le bureau dépend trop de Moussa Bah');
    await expect(alerte).toContainText('75 %');
    await expect(alerte).toContainText('Clients suivis par elle seulement : 4.');
    const lignes = page.locator('[data-test=personne]');
    await expect(lignes).toHaveCount(3);
    await expect(lignes.nth(0)).toContainText('Moussa Bah');
    await expect(lignes.nth(1)).toContainText('Absence du');

    await expect(page.locator('[data-test=absence]')).toHaveCount(1);
    await expect(page.locator('[data-test=absence]')).toContainText('Remplacé par Moussa Bah');
    await expect(page.locator('[data-test=absence]')).toContainText('En ce moment');

    const form = page.locator('[data-test=form-absence]');
    await form.getByLabel('Qui est absent').selectOption({ label: 'Moussa Bah' });
    await form.getByLabel('Du', { exact: true }).fill('2027-01-10');
    await form.getByLabel('Au (inclus)').fill('2027-01-12');
    await form.getByLabel('Motif').selectOption('formation');
    // La personne absente ne peut pas se remplacer elle-même
    await expect(form.getByLabel('Qui la remplace').locator('option', { hasText: 'Moussa Bah' })).toHaveCount(0);
    await form.getByLabel('Qui la remplace').selectOption({ label: 'Kaloum Digital' });
    await form.getByRole('button', { name: 'Enregistrer l\'absence' }).click();
    await expect.poll(() => envois[0]).toEqual({ user_id: 13, du: '2027-01-10', au: '2027-01-12', motif: 'formation', note: null, remplacant_id: 1 });
    await expect(page.locator('[data-test=absence]')).toHaveCount(2);

    await page.locator('[data-test=absence]', { hasText: 'Awa Diallo' }).getByRole('button', { name: 'Annuler' }).click();
    await page.locator('app-confirmation').getByRole('button', { name: 'Annuler l\'absence' }).click();
    await expect.poll(() => annulee).toBe(true);
    await expect(page.locator('[data-test=absence]')).toHaveCount(1);
  });

  test('lecteur : pas de tableau, ne déclare et n\'annule que ses absences', async ({ page }) => {
    const envois: Record<string, unknown>[] = [];
    let tableauDemande = false;
    await simuler(page, {
      'GET /api/entreprise/me/droits': LECTEUR,
      'GET /api/bureau/tableau': () => { tableauDemande = true; return TABLEAU; },
      'GET /api/bureau/absences': { absences: [absence(5, { id: 12, nom: 'Awa Diallo' }), absence(7, { id: 13, nom: 'Moussa Bah' }, { en_cours: false })],
        motifs: MOTIFS, equipe: EQUIPE, moi: 12, pour_tous: false },
      'POST /api/bureau/absences': (route) => {
        envois.push(route.request().postDataJSON());
        return { statut: 201, corps: { message: 'Absence enregistrée.', absence: absence(8, { id: 12, nom: 'Awa Diallo' }) } };
      },
    });
    await page.goto('/entreprisedashboard/bureau/equipe');
    await expect(page.locator('[data-test=absence]')).toHaveCount(2);
    await expect(page.locator('[data-test=dependance]')).toHaveCount(0);
    expect(tableauDemande).toBe(false);
    await expect(page.locator('[data-test=absence]', { hasText: 'Moi' }).getByRole('button', { name: 'Annuler' })).toBeVisible();
    await expect(page.locator('[data-test=absence]', { hasText: 'Moussa Bah' }).getByRole('button', { name: 'Annuler' })).toHaveCount(0);

    const form = page.locator('[data-test=form-absence]');
    await expect(form.getByLabel('Qui est absent')).toHaveCount(0);
    await form.getByLabel('Du', { exact: true }).fill('2027-02-01');
    await form.getByLabel('Au (inclus)').fill('2027-02-01');
    await form.getByRole('button', { name: 'Enregistrer l\'absence' }).click();
    await expect.poll(() => envois[0]).toEqual({ du: '2027-02-01', au: '2027-02-01', motif: 'conge', note: null, remplacant_id: null });
  });
});
