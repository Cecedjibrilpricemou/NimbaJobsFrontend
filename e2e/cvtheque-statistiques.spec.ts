import { expect, test } from '@playwright/test';
import { connecter, OFFRES, simuler } from './outils';

/** Lot 11.1 premium : vues et statistiques des offres, CVthèque (entreprise et candidat). */
const TOUTES = ['offres', 'candidatures', 'decider', 'stages', 'profil', 'membres', 'abonnement', 'historique'];
const droits = (permissions: string[], extra = {}) => ({
  proprietaire: true, role: 'proprietaire', libelle_role: 'Propriétaire', permissions, lecture_seule: false, entreprise: 'Kaloum', ...extra,
});
const jours = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(Date.now() - (29 - i) * 86_400_000).toISOString().slice(0, 10);
  return { jour: d, vues: i === 29 ? 12 : i % 5, candidatures: i === 29 ? 2 : 0 };
});
const STATS = (detail: boolean) => ({
  offre: { id: 101, titre: 'Stage développeur Angular' }, vues: 86, candidatures: 4, taux: 4.7,
  par_statut: { en_attente: 2, entretien: 1, refusee: 1 }, vues_depuis: '2026-12-01', detail,
  jours: detail ? jours : null,
  a_la_une: detail ? { periodes: [{ du: '2026-12-10', au: '2026-12-17' }], vues_jour_pendant: 9.5, vues_jour_hors: 2.1 } : null,
});
const profil = (id: number, nom: string, extra = {}) => ({
  id, nom, type_profil: 'diplome', metier: 'Comptable', domaine: 'Finance', filiere: null, niveau_etude: null, annees_experience: 3,
  ville: 'Conakry', pays: 'Guinée', competences: ['Sage', 'Excel'], langues: [], disponibilite: null, presentation_courte: 'Rigoureuse et ponctuelle.',
  experiences_verifiees: 0, deja_contacte_le: null, ...extra,
});

test('page de l\'offre : le navigateur signale la vue', async ({ page }) => {
  let vue = false;
  await simuler(page, {
    'GET /api/public/offres/101': { ...OFFRES[0], reactivite: null },
    'POST /api/public/offres/101/vue': () => { vue = true; return {}; },
  });
  await page.goto('/offres/101');
  await expect.poll(() => vue).toBe(true);
});

test.describe('Entreprise', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('Mes offres : vues, puis statistiques avec un pass', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/entreprise/me/offres': [{ ...OFFRES[0], candidatures_count: 4, moderation: 'publiee', candidatures_closes: false, vues_total: '86' }],
      'GET /api/entreprise/me/offres/101/statistiques': STATS(true),
    });
    await page.goto('/entreprisedashboard/offre');
    await expect(page.locator('[data-test=vues-offre]').first()).toContainText('Vues : 86');
    await page.locator('[data-test=stats-offre]').first().click();
    await expect(page).toHaveURL(/statistiques\/101/);
    await expect(page.locator('[data-test=stat-vues]')).toHaveText('86');
    await expect(page.locator('[data-test=stat-taux]')).toHaveText('4.7 %');
    await expect(page.locator('[data-test=courbe] .colonne')).toHaveCount(30);
    await expect(page.locator('[data-test=effet-une]')).toContainText('9.5');
    await page.getByText('Voir les chiffres jour par jour').click();
    await expect(page.locator('[data-test=courbe] tbody tr').first()).toContainText('12');
  });

  test('statistiques en Gratuit : totaux et invitation au pass', async ({ page }) => {
    await simuler(page, { 'GET /api/entreprise/me/droits': droits(TOUTES), 'GET /api/entreprise/me/offres/101/statistiques': STATS(false) });
    await page.goto('/entreprisedashboard/statistiques/101');
    await expect(page.locator('[data-test=stat-vues]')).toHaveText('86');
    await expect(page.locator('[data-test=pass-stats]')).toContainText('Suivez votre offre jour par jour');
    await expect(page.locator('[data-test=courbe]')).toHaveCount(0);
  });

  test('CVthèque sans pass : nombre de profils et lien vers les formules', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/entreprise/me/cvtheque': { pass_requis: true, total: 42, profils: [] },
    });
    await page.goto('/entreprisedashboard/cvtheque');
    await expect(page.getByRole('link', { name: 'CVthèque' })).toBeVisible();
    await expect(page.locator('[data-test=cvtheque-pass]')).toContainText('42 profils disponibles');
    await expect(page.locator('[data-test=cvtheque-pass]').getByRole('link', { name: 'Voir les formules' })).toBeVisible();
  });

  test('CVthèque avec un pass : chercher puis contacter', async ({ page }) => {
    const recherches: string[] = [];
    const envois: unknown[] = [];
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(TOUTES),
      'GET /api/entreprise/me/cvtheque': (route) => {
        recherches.push(new URL(route.request().url()).search);
        return { pass_requis: false, total: 2, page: 1, pages: 1, quota: 30, contacts_utilises: 3, offres: [{ id: 101, titre: 'Stage développeur Angular' }],
          profils: [profil(5, 'Awa D.', { experiences_verifiees: 2 }), profil(6, 'Moussa B.', { deja_contacte_le: '2026-12-20T10:00:00Z' })] };
      },
      'POST /api/entreprise/me/cvtheque/5/contacter': (route) => {
        envois.push(route.request().postDataJSON());
        return { statut: 201, corps: { message: 'Message envoyé par email.', contacts_utilises: 4, deja_contacte_le: '2026-12-25T10:00:00Z' } };
      },
    });
    await page.goto('/entreprisedashboard/cvtheque');
    const cartes = page.locator('[data-test=profil-cvtheque]');
    await expect(cartes).toHaveCount(2);
    await expect(cartes.first()).toContainText('2 expériences vérifiées');
    await expect(cartes.nth(1)).toContainText('Contacté le');
    await expect(page.locator('[data-test=cvtheque-resume]')).toContainText('3 sur 30');

    await page.getByLabel('Métier, domaine ou compétence').fill('sage');
    await page.getByLabel('Avec une expérience vérifiée').check();
    await page.getByRole('button', { name: 'Rechercher' }).click();
    await expect.poll(() => recherches.at(-1)).toContain('q=sage');
    expect(recherches.at(-1)).toContain('verifie=1');

    await cartes.first().getByRole('button', { name: 'Contacter' }).click();
    const form = page.locator('[data-test=form-contact]');
    await form.getByLabel('Votre message').fill('Bonjour, votre profil nous intéresse pour un poste de comptable.');
    await form.getByLabel('Offre concernée (facultatif)').selectOption({ label: 'Stage développeur Angular' });
    await form.getByRole('button', { name: 'Envoyer par email' }).click();
    await expect.poll(() => envois[0]).toEqual({ message: 'Bonjour, votre profil nous intéresse pour un poste de comptable.', offre_id: 101 });
    await expect(cartes.first()).toContainText('Contacté le');
    await expect(page.locator('[data-test=cvtheque-resume]')).toContainText('4 sur 30');
  });
});

test.describe('Candidat', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'etudiant');
  });

  test('choisir de figurer dans la CVthèque, voir les entreprises qui ont écrit', async ({ page }) => {
    const reglages: unknown[] = [];
    await simuler(page, {
      'GET /api/cvtheque': { visible: false, depuis: null, apercu: profil(9, 'Awa D.'),
        contacts: [{ id: 1, entreprise: { id: 7, nom: 'Kaloum Services' }, offre: { id: 101, titre: 'Assistant comptable' }, message: 'Bonjour Awa, votre profil nous intéresse.', le: '2026-12-24T09:00:00Z' }] },
      'PUT /api/cvtheque': (route) => {
        reglages.push(route.request().postDataJSON());
        return { message: 'Votre profil est visible des entreprises abonnées.', visible: true };
      },
    });
    await page.goto('/dashboardetudiant/cvtheque');
    await expect(page.locator('[data-test=etat-cvtheque]')).toContainText('Désactivé');
    await expect(page.getByText('Awa D.')).toBeVisible();
    await expect(page.locator('[data-test=contact-recu]')).toContainText('Kaloum Services');
    await page.getByRole('switch', { name: 'Les entreprises abonnées peuvent trouver mon profil' }).check();
    await expect.poll(() => reglages[0]).toEqual({ visible: true });
    await expect(page.locator('[data-test=etat-cvtheque]')).toContainText('Activé depuis le');
  });

  test('sans profil : invitation à le compléter', async ({ page }) => {
    await simuler(page, { 'GET /api/cvtheque': { statut: 404, corps: { message: 'Complétez d\'abord votre profil.', profil_requis: true } } });
    await page.goto('/dashboardetudiant/cvtheque');
    await expect(page.getByRole('link', { name: 'Compléter mon profil' })).toBeVisible();
  });
});
