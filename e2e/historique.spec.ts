import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 5.1 premium : historique d'activité (lecture seule, filtres, droits). */
const LIGNES = [
  { id: 3, cree_le: '2026-12-25T10:15:00Z', categorie: 'candidatures', action: 'entretien_programme', libelle: 'Entretien programmé',
    objet: 'Mamadou Bah — Comptable', details: { date_entretien: '2026-12-28 10:00', avant: 'Vue', apres: 'Entretien' },
    auteur: { type: 'membre', nom: 'Awa Diallo', email: 'awa@exemple.test', role: 'Recruteur' } },
  { id: 2, cree_le: '2026-12-24T09:00:00Z', categorie: 'abonnement', action: 'pass_offert', libelle: 'Pass offert', objet: 'Pass Pro 6 mois', details: null,
    auteur: { type: 'admin', nom: 'Équipe Nimba Jobs', email: null, role: null } },
  { id: 1, cree_le: '2026-12-23T08:30:00Z', categorie: 'offres', action: 'offre_supprimee', libelle: 'Offre supprimée', objet: 'Comptable junior', details: null,
    auteur: { type: 'proprietaire', nom: null, email: 'entreprise@exemple.test', role: 'Propriétaire' } },
];
const TYPES = [
  { valeur: 'offres', libelle: 'Offres' }, { valeur: 'candidatures', libelle: 'Candidatures' }, { valeur: 'equipe', libelle: 'Équipe' },
];
const page = (lignes: unknown[], extra = {}) => ({
  lignes, page: 1, pages: 1, total: lignes.length, par_page: 50, personnes: [{ valeur: '12', libelle: 'Awa Diallo' }], types: TYPES, ...extra,
});
const PERMISSIONS = ['offres', 'candidatures', 'decider', 'stages', 'profil', 'membres', 'abonnement', 'historique'];

test.describe('Historique', () => {
  test.beforeEach(async ({ page: p }) => {
    await connecter(p, 'entreprise');
  });

  test('lignes avec la personne, les détails, et filtres envoyés à l\'API', async ({ page: p }) => {
    const appels: string[] = [];
    await simuler(p, {
      'GET /api/entreprise/me/droits': { proprietaire: true, role: 'proprietaire', libelle_role: 'Propriétaire', permissions: PERMISSIONS, lecture_seule: false, entreprise: 'Kaloum' },
      'GET /api/entreprise/me/historique': (route) => {
        const url = new URL(route.request().url());
        appels.push(url.search);
        return url.searchParams.get('type') === 'offres' ? page([LIGNES[2]]) : page(LIGNES);
      },
    });
    await p.goto('/entreprisedashboard/historique');
    await expect(p.getByRole('link', { name: 'Historique' })).toBeVisible();
    await expect(p.locator('[data-test=total-historique]')).toHaveText('3 action(s)');
    const premiere = p.locator('[data-test=ligne-historique]').first();
    await expect(premiere).toContainText('Entretien programmé');
    await expect(premiere).toContainText('Mamadou Bah — Comptable');
    await expect(premiere).toContainText('Vue → Entretien');
    await expect(premiere).toContainText('Entretien le 28/12/2026 à 10:00');
    await expect(premiere).toContainText('Awa Diallo');
    await expect(premiere).toContainText('Recruteur · awa@exemple.test');
    await expect(p.locator('[data-test=ligne-historique]').nth(1)).toContainText('Équipe Nimba Jobs');
    // Aucune action de modification ou de suppression
    await expect(p.locator('[data-test=ligne-historique] button')).toHaveCount(0);

    await p.locator('#h-type').selectOption('offres');
    await expect(p.locator('[data-test=ligne-historique]')).toHaveCount(1);
    await expect.poll(() => appels.at(-1)).toContain('type=offres');
    await p.locator('#h-personne').selectOption('12');
    await expect.poll(() => appels.at(-1)).toContain('personne=12');
    await p.locator('#h-recherche').fill('Comptable');
    await p.getByRole('button', { name: 'Lancer la recherche' }).click();
    await expect.poll(() => appels.at(-1)).toContain('recherche=Comptable');
    await p.getByRole('button', { name: 'Effacer les filtres' }).click();
    await expect.poll(() => appels.at(-1)).toBe('?page=1');
  });

  test('pages : 50 lignes par page', async ({ page: p }) => {
    const pages: string[] = [];
    await simuler(p, {
      'GET /api/entreprise/me/droits': { proprietaire: true, role: 'proprietaire', libelle_role: 'Propriétaire', permissions: PERMISSIONS, lecture_seule: false, entreprise: 'Kaloum' },
      'GET /api/entreprise/me/historique': (route) => {
        const n = new URL(route.request().url()).searchParams.get('page') ?? '1';
        pages.push(n);
        return page(LIGNES, { page: Number(n), pages: 2, total: 53 });
      },
    });
    await p.goto('/entreprisedashboard/historique');
    await expect(p.getByText('Page 1 / 2')).toBeVisible();
    await p.getByRole('button', { name: 'Suivant' }).click();
    await expect(p.getByText('Page 2 / 2')).toBeVisible();
    expect(pages).toEqual(['1', '2']);
  });

  test('sans « Voir l\'historique » : pas de lien dans le menu', async ({ page: p }) => {
    await simuler(p, {
      'GET /api/entreprise/me/droits': { proprietaire: false, role: 'recruteur', libelle_role: 'Recruteur', permissions: ['offres', 'candidatures', 'decider'], lecture_seule: false, entreprise: 'Kaloum' },
      'GET /api/entreprise/me/offres': [],
    });
    await p.goto('/entreprisedashboard/offre');
    await expect(p.getByRole('link', { name: 'Historique' })).toHaveCount(0);
  });
});
