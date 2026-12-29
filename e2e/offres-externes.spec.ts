import { expect, test } from '@playwright/test';
import { BOURSE, connecter, simuler } from './outils';

/** Offres sur le site de l'organisme : inviter à créer un compte, « J'ai postulé », statistiques admin. */
test.describe('Visiteur sans compte', () => {
  test('encart et fenêtre avant de partir, une fois par jour, jamais bloquante', async ({ page, context }) => {
    let clics = 0;
    await simuler(page, {
      'GET /api/public/offres/104': BOURSE,
      'POST /api/public/offres/104/clic-externe': () => { clics++; return {}; },
    });
    await page.goto('/offres/104');
    const encart = page.locator('[data-test=invitation-compte]');
    await expect(encart).toContainText('Créez votre compte gratuit en 1 minute');
    await expect(encart.getByRole('link', { name: 'Créer mon compte' })).toHaveAttribute('href', /InscriptionEtudiant\?returnUrl=%2Foffres%2F104&origine=104/);

    // Premier clic : la fenêtre s'ouvre, le site n'est pas encore ouvert
    await page.locator('[data-test=postuler-ailleurs]').click();
    const fenetre = page.getByRole('dialog', { name: /Avant de partir/ });
    await expect(fenetre).toBeVisible();
    await expect.poll(() => clics).toBe(1);
    await expect(fenetre.getByRole('link', { name: 'Créer mon compte' })).toBeVisible();

    // « Continuer vers le site » ouvre bien le site de l'organisme
    const onglet = context.waitForEvent('page');
    await fenetre.getByRole('button', { name: /Continuer vers le site/ }).click();
    expect((await onglet).url()).toContain('exemple.org/bourses');
    await expect(fenetre).toHaveCount(0);

    // Deuxième clic le même jour : pas de fenêtre, le lien s'ouvre directement
    const second = context.waitForEvent('page');
    await page.locator('[data-test=postuler-ailleurs]').click();
    expect((await second).url()).toContain('exemple.org/bourses');
    await expect(page.getByRole('dialog', { name: /Avant de partir/ })).toHaveCount(0);
  });

  test('l\'inscription depuis l\'offre envoie l\'offre d\'origine', async ({ page }) => {
    await simuler(page, {});
    await page.goto('/InscriptionEtudiant?returnUrl=%2Foffres%2F104&origine=104');
    // Le lien « Se connecter » garde le retour sur l'offre
    await expect(page.getByRole('link', { name: 'Se connecter', exact: true })).toHaveAttribute('href', /returnUrl=%2Foffres%2F104/);
  });
});

test.describe('Candidat connecté', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'etudiant');
  });

  test('« J\'ai postulé » ajoute l\'offre, puis la retirer', async ({ page }) => {
    let declarations = 0;
    let retraits = 0;
    await simuler(page, {
      'GET /api/public/offres/104': BOURSE,
      'GET /api/candidature': [],
      'GET /api/candidatures-externes': [],
      'POST /api/public/offres/104/clic-externe': {},
      'POST /api/offres/104/postule-ailleurs': () => { declarations++; return { statut: 201, corps: { message: 'Ajoutée à vos candidatures.', candidature: {} } }; },
      'DELETE /api/offres/104/postule-ailleurs': () => { retraits++; return { message: 'Retirée de vos candidatures.' }; },
    });
    await page.goto('/dashboardetudiant/offres/104');
    await expect(page.locator('[data-test=invitation-compte]')).toHaveCount(0);
    const suivi = page.locator('[data-test=suivi-externe]');
    await expect(suivi).toContainText('Après avoir postulé sur leur site');

    // Connecté : pas de fenêtre, le site s'ouvre ; le texte invite à garder la trace
    const onglet = page.context().waitForEvent('page');
    await page.locator('[data-test=postuler-ailleurs]').click();
    await onglet;
    await expect(page.getByRole('dialog', { name: /Avant de partir/ })).toHaveCount(0);
    await expect(suivi).toContainText('Vous avez postulé sur leur site ?');

    await suivi.getByRole('button', { name: 'J\'ai postulé' }).click();
    await expect.poll(() => declarations).toBe(1);
    await expect(suivi).toContainText('Dans vos candidatures');
    await suivi.getByRole('button', { name: 'Retirer' }).click();
    await expect.poll(() => retraits).toBe(1);
    await expect(suivi.getByRole('button', { name: 'J\'ai postulé' })).toBeVisible();
  });

  test('déjà indiquée : affichée comme suivie', async ({ page }) => {
    await simuler(page, {
      'GET /api/public/offres/104': BOURSE,
      'GET /api/candidature': [],
      'GET /api/candidatures-externes': [{ id: 1, le: '2026-12-20T09:00:00Z', offre: { id: 104, titre: BOURSE.titre, type: 'bourse',
        organisme: 'Fondation Exemple', lien_candidature: BOURSE.lien_candidature, date_limite: '2027-01-31', visible: true } }],
    });
    await page.goto('/dashboardetudiant/offres/104');
    await expect(page.locator('[data-test=suivi-externe]')).toContainText('Dans vos candidatures');
  });

  test('Mes candidatures : bloc « Sur le site de l\'organisme »', async ({ page }) => {
    let retraits = 0;
    await simuler(page, {
      'GET /api/candidature': [],
      'GET /api/cabinet/presentations': [],
      'GET /api/candidatures-externes': [{ id: 1, le: '2026-12-20T09:00:00Z', offre: { id: 104, titre: BOURSE.titre, type: 'bourse',
        organisme: 'Fondation Exemple', lien_candidature: BOURSE.lien_candidature, date_limite: '2027-01-31', visible: true } }],
      'DELETE /api/offres/104/postule-ailleurs': () => { retraits++; return { message: 'Retirée de vos candidatures.' }; },
    });
    await page.goto('/dashboardetudiant/candidature');
    const bloc = page.locator('[data-test=candidatures-externes]');
    await expect(bloc).toContainText('Sur le site de l\'organisme');
    const ligne = bloc.locator('[data-test=candidature-externe]');
    await expect(ligne).toContainText('Bourse de master en santé publique');
    await expect(ligne).toContainText('Fondation Exemple');
    await expect(ligne.getByRole('link', { name: /Leur site/ })).toHaveAttribute('href', 'https://exemple.org/bourses');
    await ligne.getByRole('button', { name: 'Retirer' }).click();
    await expect.poll(() => retraits).toBe(1);
    await expect(bloc).toHaveCount(0);
  });
});

test('admin : clics, comptes créés et « J\'ai postulé » sur la page Impact', async ({ page }) => {
  await connecter(page, 'admin');
  const periodes: string[] = [];
  await simuler(page, {
    'GET /api/admin/impact': {
      periode: '365', genere_le: '2026-12-03T08:00:00Z',
      chiffres: { candidats_inscrits: 1, entreprises_validees: 1, offres_publiees: 1, candidatures: 1, placements: 1,
        taux_acceptation: null, delai_moyen_jours: null, dossiers_termines: 0, satisfaction: null, avis_publies: 0 },
      placements_par_nature: {}, placements_par_pays: {}, placements_par_filiere: {}, placements_par_profil: {},
      placements_par_genre: {}, offres_par_type: {}, evolution: [],
    },
    'GET /api/admin/offres-externes': (route) => {
      periodes.push(new URL(route.request().url()).searchParams.get('periode') ?? '');
      return { periode: '365', clics: 340, comptes_crees: 27, candidatures_declarees: 41,
        offres: [{ id: 104, titre: BOURSE.titre, type: 'bourse', organisme: 'Fondation Exemple', clics: 210, comptes_crees: 18, candidatures_declarees: 25 }] };
    },
  });
  await page.goto('/admin/impact');
  const bloc = page.locator('[data-test=offres-externes-admin]');
  await expect(bloc.locator('[data-test=externes-clics]')).toHaveText('340');
  await expect(bloc.locator('[data-test=externes-comptes]')).toHaveText('27');
  await expect(bloc.locator('[data-test=offre-externe]')).toContainText('Fondation Exemple');
  await page.getByRole('button', { name: '30 jours' }).click();
  await expect.poll(() => periodes).toContain('30');
});
