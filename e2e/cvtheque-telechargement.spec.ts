import { expect, Page, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** CVthèque : téléchargement des CV autorisé par le candidat (un par un, ou ZIP d'une recherche). */
const TOUTES = ['offres', 'candidatures', 'decider', 'stages', 'profil', 'membres', 'abonnement', 'historique'];
const droits = {
  proprietaire: true, role: 'proprietaire', libelle_role: 'Propriétaire', permissions: TOUTES, lecture_seule: false, entreprise: 'Kaloum',
};
const profil = (id: number, nom: string, extra = {}) => ({
  id, nom, type_profil: 'diplome', metier: 'Développeur frontend', domaine: 'Informatique', filiere: null, niveau_etude: null, annees_experience: 2,
  ville: 'Conakry', pays: 'Guinée', competences: ['Angular'], langues: [], disponibilite: null, presentation_courte: null,
  experiences_verifiees: 0, deja_contacte_le: null, cv_telechargeable: true, ...extra,
});
const resultat = (q: string, extra = {}) => ({
  pass_requis: false, total: 3, page: 1, pages: 1, quota: 100, contacts_utilises: 0, offres: [],
  cv_disponibles: q ? 2 : null, telechargements_jour: 4, plafond_jour: 500, cv_par_zip: 100,
  profils: [profil(5, 'Awa D.'), profil(6, 'Binta S.'), profil(7, 'Cheick K.', { cv_telechargeable: false })], ...extra,
});

/** Réponse binaire (les simulations JSON ne couvrent pas les fichiers) */
async function fichier(page: Page, motif: string, nom: string, type: string, enTetes: Record<string, string> = {}, corps: unknown[] = []) {
  await page.route(motif, async (route) => {
    corps.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, body: 'PK-test', headers: {
      'Content-Type': type, 'Content-Disposition': `attachment; filename="${nom}"`, ...enTetes,
    } });
  });
}

test.describe('Entreprise', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('télécharger un CV autorisé', async ({ page }) => {
    await simuler(page, { 'GET /api/entreprise/me/droits': droits, 'GET /api/entreprise/me/cvtheque': resultat('') });
    await fichier(page, '**/api/entreprise/me/cvtheque/5/cv', 'Developpeur frontend - Awa D.pdf', 'application/pdf');
    await page.goto('/entreprisedashboard/cvtheque');

    const cartes = page.locator('[data-test=profil-cvtheque]');
    await expect(cartes).toHaveCount(3);
    await expect(cartes.nth(2).locator('[data-test=cv-telechargeable]')).toHaveCount(0);
    // Sans mot-clé : pas de case ni de ZIP, une astuce à la place
    await expect(page.locator('[data-test=lot-cv]')).toHaveCount(0);
    await expect(cartes.first().getByRole('checkbox')).toHaveCount(0);
    await expect(page.getByText('Cherchez un métier ou une compétence pour télécharger plusieurs CV')).toBeVisible();

    const telechargement = page.waitForEvent('download');
    await cartes.first().getByRole('button', { name: 'Télécharger le CV' }).click();
    expect((await telechargement).suggestedFilename()).toBe('Developpeur frontend - Awa D.pdf');
  });

  test('ZIP des CV d\'une recherche, sans les fiches décochées', async ({ page }) => {
    const recherches: string[] = [];
    const envois: unknown[] = [];
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits,
      'GET /api/entreprise/me/cvtheque': (route) => {
        const params = new URL(route.request().url()).searchParams;
        recherches.push(params.toString());
        return resultat(params.get('q') ?? '');
      },
    });
    await fichier(page, '**/api/entreprise/me/cvtheque/cv-zip', 'CV - frontend.zip', 'application/zip', { 'X-Nombre-Cv': '1' }, envois);
    await page.goto('/entreprisedashboard/cvtheque');

    await page.getByLabel('Métier, domaine ou compétence').fill('frontend');
    await page.getByLabel('Ville').fill('Conakry');
    await page.getByRole('button', { name: 'Rechercher' }).click();
    await expect.poll(() => recherches.at(-1)).toContain('q=frontend');

    const lot = page.locator('[data-test=lot-cv]');
    await expect(lot).toContainText('2 CV téléchargeables pour « frontend »');
    await expect(lot).toContainText('4 téléchargés aujourd\'hui');
    const bouton = lot.getByRole('button', { name: /Télécharger les CV de cette recherche/ });
    await expect(bouton).toContainText('(2)');

    // Décocher une fiche ; changer le champ de recherche sans relancer ne change pas le ZIP
    await page.locator('[data-test=profil-cvtheque]').nth(1).getByLabel('Dans le ZIP').uncheck();
    await expect(bouton).toContainText('(1)');
    await page.getByLabel('Métier, domaine ou compétence').fill('comptable');

    const telechargement = page.waitForEvent('download');
    await bouton.click();
    expect((await telechargement).suggestedFilename()).toBe('CV - frontend.zip');
    expect(envois[0]).toEqual({ exclus: [6], q: 'frontend', ville: 'Conakry' });
    await expect(lot).toContainText('5 téléchargés aujourd\'hui');

    // Tout décocher sur la page : rien à télécharger
    await lot.getByRole('button', { name: 'Tout cocher sur cette page' }).click();
    await expect(bouton).toContainText('(2)');
    await lot.getByRole('button', { name: 'Tout décocher sur cette page' }).click();
    await expect(bouton).toBeDisabled();
  });

  test('plafond du jour atteint : message de l\'API', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits,
      'GET /api/entreprise/me/cvtheque': resultat(''),
      'GET /api/entreprise/me/cvtheque/5/cv': { statut: 422, corps: { message: 'Vous avez atteint la limite de 500 CV téléchargés aujourd\'hui. Réessayez demain.', code: 'plafond_atteint' } },
    });
    await page.goto('/entreprisedashboard/cvtheque');
    await page.locator('[data-test=profil-cvtheque]').first().getByRole('button', { name: 'Télécharger le CV' }).click();
    await expect(page.getByText('Vous avez atteint la limite de 500 CV téléchargés aujourd\'hui.')).toBeVisible();
  });
});

test.describe('Candidat', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'etudiant');
  });

  const ma = (extra = {}) => ({
    visible: true, depuis: '2026-12-01T09:00:00Z', apercu: profil(9, 'Awa D.'), contacts: [],
    cv_telechargeable: false, a_un_cv: true, telechargements: [], ...extra,
  });

  test('autoriser le téléchargement du CV, voir qui l\'a téléchargé', async ({ page }) => {
    const reglages: unknown[] = [];
    await simuler(page, {
      'GET /api/cvtheque': ma({ telechargements: [{ id: 1, entreprise: { id: 7, nom: 'Kaloum Services' }, le: '2026-12-27T09:00:00Z' }] }),
      'PUT /api/cvtheque': (route) => {
        reglages.push(route.request().postDataJSON());
        return { message: 'Les entreprises abonnées peuvent télécharger votre CV.', visible: true, cv_telechargeable: true };
      },
    });
    await page.goto('/dashboardetudiant/cvtheque');
    await expect(page.locator('[data-test=etat-cv]')).toContainText('jamais votre CV');
    await expect(page.locator('[data-test=telechargement-recu]')).toContainText('Kaloum Services');

    await page.getByRole('switch', { name: 'Les entreprises abonnées peuvent télécharger mon CV' }).check();
    await expect.poll(() => reglages[0]).toEqual({ cv: true });
    await expect(page.locator('[data-test=etat-cv]')).toContainText('avec les coordonnées qu\'il contient');
    await expect(page.getByRole('switch', { name: 'Les entreprises abonnées peuvent trouver mon profil' })).toBeChecked();
  });

  test('sans CV enregistré : interrupteur bloqué et lien vers le profil', async ({ page }) => {
    await simuler(page, { 'GET /api/cvtheque': ma({ a_un_cv: false }) });
    await page.goto('/dashboardetudiant/cvtheque');
    await expect(page.getByRole('switch', { name: 'Les entreprises abonnées peuvent télécharger mon CV' })).toBeDisabled();
    await expect(page.locator('[data-test=etat-cv]').getByRole('link', { name: 'Ajouter mon CV' })).toBeVisible();
  });
});
