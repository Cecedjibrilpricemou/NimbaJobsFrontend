import { expect, test } from '@playwright/test';
import { connecter, OFFRES, simuler } from './outils';

/** Lot 2 premium : date limite, clôture des candidatures, réponse automatique et alerte des 10 jours. */
const candidature = (id: number, champs: Record<string, unknown> = {}) => ({
  id, offre_id: '101', user_id: String(id), status: 'en_attente', lettre_motivation: 'Je suis motivée par ce poste.', cv: 'cv.pdf', cv_est_fichier: true,
  created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', offre: { id: 101, titre: 'Stage développeur Angular' },
  user: { id, email: `candidat${id}@exemple.test`, profile: { prenom: `Awa${id}`, nom: 'Camara', type_profil: 'diplome' } },
  ...champs,
});

const MES_OFFRES = [
  { ...OFFRES[0], candidatures_count: 3, candidatures_en_attente_count: 1, candidatures_en_retard_count: 2,
    candidatures_closes: false, limite_candidature: '2027-01-15T23:59:59.000000Z', cloturee_le: null },
  { ...OFFRES[1], candidatures_count: 1, candidatures_en_attente_count: 0, candidatures_en_retard_count: 1,
    candidatures_closes: true, limite_candidature: '2026-12-10T23:59:59.000000Z', cloturee_le: null },
];

test.describe('Entreprise', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('clôturer les candidatures après confirmation', async ({ page }) => {
    let cloturee = false;
    await simuler(page, {
      'GET /api/entreprise/me/offres': MES_OFFRES,
      'POST /api/offre/101/cloturer': () => {
        cloturee = true;
        return { message: '2 candidats attendent une réponse : vous avez 7 jours pour leur répondre. Ensuite, ils recevront une réponse automatique.',
          en_attente: 2, offre: { ...OFFRES[0], candidatures_closes: true, cloturee_le: '2026-12-24T10:00:00Z' } };
      },
    });
    await page.goto('/entreprisedashboard/offre');

    // Offre déjà close : pas de bouton ; offre ouverte : date limite affichée
    await expect(page.getByRole('button', { name: 'Clôturer les candidatures' })).toHaveCount(1);
    await expect(page.getByText('Candidatures jusqu\'au 15/01/2027')).toBeVisible();
    await expect(page.getByText('2 attendent depuis plus de 10 jours')).toBeVisible();

    await page.getByRole('button', { name: 'Clôturer les candidatures' }).click();
    const fenetre = page.getByRole('alertdialog');
    await expect(fenetre).toContainText('vous ne pourrez pas la rouvrir');
    await fenetre.getByRole('button', { name: 'Clôturer les candidatures' }).click();

    await expect.poll(() => cloturee).toBe(true);
    await expect(page.getByText('vous avez 7 jours pour leur répondre')).toBeVisible();
    await expect(page.getByText('Candidatures clôturées le 24/12/2026')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clôturer les candidatures' })).toHaveCount(0);
  });

  test('le tableau de bord signale les candidatures sans réponse depuis plus de 10 jours', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/offres': MES_OFFRES,
      'GET /api/candidature': [candidature(1, { en_attente_depuis: 12 }), candidature(2, { status: 'vue', en_attente_depuis: 3 })],
    });
    await page.goto('/entreprisedashboard/dashboard');
    await expect(page.getByText('3 candidatures attendent depuis plus de 10 jours')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Répondre aux candidats' })).toBeVisible();
    await expect(page.getByText('En attente depuis 12 jours')).toBeVisible();
    await expect(page.getByText('En attente depuis 3 jours')).toHaveCount(0);
  });

  test('la liste des candidatures montre l\'attente, et une candidature close ne se modifie plus', async ({ page }) => {
    await simuler(page, {
      'GET /api/candidature': [
        candidature(1, { en_attente_depuis: 12 }),
        candidature(2, { status: 'cloturee', reponse_auto: true, en_attente_depuis: null }),
      ],
    });
    await page.goto('/entreprisedashboard/listecandidature');
    await expect(page.getByText('En attente depuis 12 jours')).toBeVisible();
    const close = page.locator('tr', { hasText: 'Awa2' });
    await expect(close).toContainText('Clôturée sans réponse');
    await expect(close.getByRole('button', { name: /Refuser|Accepter|Programmer/ })).toHaveCount(0);
  });

  test('la date limite est envoyée avec l\'offre, et refusée après la date de fin', async ({ page }) => {
    const envois: Record<string, unknown>[] = [];
    await simuler(page, {
      'POST /api/offre': (route) => {
        envois.push(route.request().postDataJSON());
        return { statut: 201, corps: { message: 'Offre publiée.', offre: { id: 1 } } };
      },
    });
    await page.goto('/entreprisedashboard/ajoutoffre');
    await page.getByLabel('Titre de l\'offre').fill('Assistant marketing');
    await page.locator('#pays').fill('guin');
    await page.keyboard.press('Enter');
    await page.locator('#location').fill('Conakry');
    await page.locator('#date_debut').fill('2027-01-10');
    await page.locator('#date_fin').fill('2027-03-10');
    await page.locator('#duree').fill('3 mois');
    await page.locator('#description').fill('Participer aux campagnes de communication et aux réseaux sociaux de l\'entreprise.');
    await page.locator('label[for=remuneration-a_negocier]').click();

    await page.locator('#date_limite_candidature').fill('2027-04-01');
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect(page.getByText('La date limite doit être avant la date de fin.')).toBeVisible();
    expect(envois).toHaveLength(0);

    await page.locator('#date_limite_candidature').fill('2027-01-05');
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect.poll(() => envois.length).toBe(1);
    expect(envois[0]['date_limite_candidature']).toBe('2027-01-05');
  });
});

test('page publique : « Candidatures closes » à la place de « Postuler »', async ({ page }) => {
  await simuler(page, { 'GET /api/public/offres/101': { ...OFFRES[0], candidatures_closes: true, limite_candidature: '2026-12-10T23:59:59.000000Z' } });
  await page.goto('/offres/101');
  await expect(page.getByText('Candidatures closes').first()).toBeVisible();
  await expect(page.getByText('La date limite de candidature est passée.', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Postuler', exact: true })).toHaveCount(0);
});

test('candidat : la réponse automatique est affichée clairement', async ({ page }) => {
  await connecter(page, 'etudiant');
  await simuler(page, {
    'GET /api/candidature': [candidature(3, { status: 'cloturee', reponse_auto: true,
      offre: { id: 101, titre: 'Stage développeur Angular', entreprise: { nom_entreprise: 'Atelier test' } } })],
  });
  await page.goto('/dashboardetudiant/candidature');
  await expect(page.getByText('Clôturée sans réponse de l\'entreprise').first()).toBeVisible();
});
