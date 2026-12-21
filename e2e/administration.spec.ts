import { expect, test } from '@playwright/test';
import { connecter, PARAMETRES, simuler } from './outils';

/** Point 13 — espace admin : accès protégé, tableau de bord d'impact, modération des avis. */
test.describe('Administration', () => {
  test('sans session : renvoi vers la connexion du back-office', async ({ page }) => {
    await simuler(page);
    await page.goto('/admin/impact');
    await expect(page).toHaveURL(/back-office\/connexion\?returnUrl=%2Fadmin%2Fimpact/);
  });

  test('un candidat ne peut pas ouvrir l\'administration', async ({ page }) => {
    await connecter(page, 'etudiant');
    await simuler(page);
    await page.goto('/admin/impact');
    await expect(page).toHaveURL(/unauthorized/);
  });

  test('tableau de bord d\'impact', async ({ page }) => {
    await connecter(page, 'admin');
    const periodes: string[] = [];
    await simuler(page, {
      'GET /api/admin/impact': (route) => {
        periodes.push(new URL(route.request().url()).searchParams.get('periode') ?? '');
        return {
          periode: '365', genere_le: '2026-12-03T08:00:00Z',
          chiffres: { candidats_inscrits: 120, entreprises_validees: 14, offres_publiees: 48, candidatures: 300, placements: 37,
            taux_acceptation: 12.3, delai_moyen_jours: 9.5, dossiers_termines: 21, satisfaction: 4.2, avis_publies: 18 },
          placements_par_nature: { stage: 25, emploi: 10, mission: 2 },
          placements_par_pays: { 'Guinée': 30, 'Sénégal': 7 },
          placements_par_filiere: { Informatique: 20, Comptabilité: 17 },
          placements_par_profil: { etudiant: 25, diplome: 12 },
          placements_par_genre: { 'Féminin': 18, 'Masculin': 19 },
          offres_par_type: { stage: 30, emploi: 18 },
          evolution: Array.from({ length: 12 }, (_, i) => ({ mois: `2026-${String(i + 1).padStart(2, '0')}`, inscrits: i * 3, candidatures: i * 8, placements: i })),
        };
      },
    });
    await page.goto('/admin/impact');
    await expect(page.getByRole('heading', { name: /Impact de la plateforme/ })).toBeVisible();
    await expect(page.locator('.tuile.principale')).toContainText('37');
    await expect(page.getByText('9,5 j')).toBeVisible();
    await expect(page.getByText('Guinée')).toBeVisible();

    await page.getByRole('button', { name: '30 jours' }).click();
    await expect.poll(() => periodes).toContain('30');
  });

  test('espace admin en anglais (dictionnaire chargé à la demande)', async ({ page, context }) => {
    await context.addCookies([{ name: 'gs_langue', value: 'en', url: 'http://127.0.0.1:4300' }]);
    await connecter(page, 'admin');
    await simuler(page, {
      'GET /api/admin/impact': {
        periode: '365', genere_le: '2026-12-03T08:00:00Z',
        chiffres: { candidats_inscrits: 1, entreprises_validees: 1, offres_publiees: 1, candidatures: 10, placements: 4,
          taux_acceptation: 40, delai_moyen_jours: 9.5, dossiers_termines: 1, satisfaction: null, avis_publies: 0 },
        placements_par_nature: { stage: 4 }, placements_par_pays: {}, placements_par_filiere: {}, placements_par_profil: {},
        placements_par_genre: {}, offres_par_type: {}, evolution: [],
      },
    });
    await page.goto('/admin/impact');
    await expect(page.getByRole('heading', { name: /Platform impact/ })).toBeVisible();
    await expect(page.getByText('candidates placed')).toBeVisible();
    await expect(page.getByText('9.5 d')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByText('Internships').first()).toBeVisible();
  });

  test('paramètres : changer puis remettre une photo de l\'accueil', async ({ page }) => {
    await connecter(page, 'admin');
    const appels: string[] = [];
    await simuler(page, {
      'POST /api/parametres/photos/accueil_1': () => {
        appels.push('envoi');
        return { message: 'Photo enregistrée.', parametres: { ...PARAMETRES, photo_accueil_1: '/parametres/photos/accueil_1?v=2' } };
      },
      'DELETE /api/parametres/photos/accueil_1': () => {
        appels.push('retour');
        return { message: 'Photo d’origine rétablie.', parametres: PARAMETRES };
      },
    });
    await page.goto('/admin/parametre');
    await page.getByRole('tab', { name: /Page d'accueil|Home page/ }).click();

    const premiere = page.locator('.photo-admin').first();
    await expect(premiere.locator('img')).toHaveAttribute('src', '/assets/images/accueil/etudiante.webp');
    await premiere.locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a', 'hex') });
    await expect(premiere.locator('img')).toHaveAttribute('src', '/api/parametres/photos/accueil_1?v=2');

    await premiere.getByRole('button', { name: /photo d'origine|original photo/i }).click();
    await expect(premiere.locator('img')).toHaveAttribute('src', '/assets/images/accueil/etudiante.webp');
    expect(appels).toEqual(['envoi', 'retour']);
  });

  test('publier une offre pour un organisme (lien de candidature)', async ({ page }) => {
    await connecter(page, 'admin');
    let envoi: Record<string, unknown> | null = null;
    await simuler(page, {
      'POST /api/offre': (route) => {
        envoi = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Enregistrement effectué avec succès.', offre: { id: 120 }, entreprise_nom: 'Fondation Exemple', is_admin: true } };
      },
    });
    await page.goto('/admin/publier-offre');
    await expect(page.getByRole('heading', { name: 'Publier une offre' })).toBeVisible();
    // Pour un organisme, le choix « sur la plateforme » n'existe pas : le lien est obligatoire
    await expect(page.getByLabel('Sur la plateforme')).toHaveCount(0);
    await page.getByLabel('Organisme qui recrute').fill('Fondation Exemple');
    await page.getByLabel('Titre de l\'offre').fill('Assistant de programme');
    // Pays : quelques lettres suffisent, Entrée choisit le premier pays proposé
    await page.locator('#pays').fill('sene');
    await page.keyboard.press('Enter');
    await expect(page.locator('#pays')).toHaveValue('Sénégal');
    await page.locator('#location').fill('Dakar');
    await page.locator('#date_debut').fill('2027-01-10');
    await page.locator('#date_fin').fill('2027-03-10');
    await page.locator('#duree').fill('6 mois');
    await page.locator('#description').fill('Appui au suivi des projets et à la rédaction des rapports.');
    // Lot Confiance : la rémunération est obligatoire (ici « À négocier »)
    await page.locator('label[for=remuneration-a_negocier]').click();
    await page.locator('#lien_candidature').fill('http://exemple.org/postuler');
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect(page.getByText('Indiquez une adresse complète qui commence par https://')).toBeVisible();
    expect(envoi).toBeNull();
    await page.locator('#lien_candidature').fill('https://exemple.org/postuler');
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect.poll(() => envoi).not.toBeNull();
    expect(envoi).toMatchObject({ organisme: 'Fondation Exemple', lien_candidature: 'https://exemple.org/postuler', titre: 'Assistant de programme',
      remuneration: 'a_negocier', salaire: null, devise: null });
    expect(envoi).not.toHaveProperty('mode_candidature');
    await expect(page).toHaveURL(/\/admin\/offre$/);
  });

  test('publier une bourse : ni mode de travail ni rémunération', async ({ page }) => {
    await connecter(page, 'admin');
    let envoi: Record<string, unknown> | null = null;
    await simuler(page, {
      'POST /api/offre': (route) => {
        envoi = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Enregistrement effectué avec succès.', offre: { id: 121 }, entreprise_nom: 'Fondation Exemple', is_admin: true } };
      },
    });
    await page.goto('/admin/publier-offre');
    await page.locator('label[for=type-bourse]').click();
    await expect(page.getByText('Mode de travail')).toHaveCount(0);
    await expect(page.locator('#salaire')).toHaveCount(0);
    await expect(page.locator('#experience')).toHaveCount(0);
    await expect(page.getByText('Date limite de candidature')).toBeVisible();
    await page.getByLabel('Organisme qui recrute').fill('Fondation Exemple');
    await page.getByLabel('Titre de l\'offre').fill('Bourse de master en santé publique');
    // Une bourse peut se passer hors d'Afrique
    await page.locator('#pays').fill('can');
    await expect(page.getByRole('option', { name: 'Canada' })).toBeVisible();
    await page.getByRole('option', { name: 'Canada' }).click();
    await page.locator('#date_debut').fill('2027-01-10');
    await page.locator('#date_fin').fill('2027-03-10');
    await page.locator('#duree').fill('2 ans');
    await page.locator('label[for=couverture-logement]').click();
    await page.locator('label[for=couverture-scolarite]').click();
    await page.locator('#description').fill('Bourse complète pour un master de deux ans au Canada.');
    await page.locator('#lien_candidature').fill('https://exemple.org/bourses');
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect.poll(() => envoi).not.toBeNull();
    // La ville est facultative pour une bourse ; la couverture suit l'ordre de la liste
    expect(envoi).toMatchObject({ type: 'bourse', pays: 'Canada', location: null, couverture: ['scolarite', 'logement'], experience: null });
    expect(envoi).not.toHaveProperty('mode_travail');
    expect(envoi).not.toHaveProperty('salaire');
  });

  test('choix du pays : recherche sans accents, monde entier seulement pour une bourse', async ({ page }) => {
    await connecter(page, 'admin');
    await simuler(page);
    await page.goto('/admin/publier-offre');
    const pays = page.locator('#pays');

    // Offre d'emploi ou de stage : l'Afrique seulement
    await pays.fill('canada');
    await expect(page.getByText('Aucun pays ne correspond')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);

    // Bourse : tous les continents ; « cote » trouve la Côte d'Ivoire, « usa » les États-Unis
    await page.locator('label[for=type-bourse]').click();
    await pays.fill('cote');
    await expect(page.getByRole('option', { name: "Côte d'Ivoire" })).toBeVisible();
    await pays.fill('usa');
    await expect(page.getByRole('option', { name: 'États-Unis' })).toBeVisible();
    await pays.fill('');
    await pays.press('ArrowDown');
    await expect(page.getByRole('listbox').getByText('Océanie')).toBeAttached();
    await pays.fill('japon');
    await pays.press('Enter');
    await expect(pays).toHaveValue('Japon');

    // Redevenue offre de stage : le Japon n'est plus possible, le pays est à choisir
    await page.locator('label[for=type-stage]').click();
    await expect(pays).toHaveValue('');
  });

  test('modération : publier un avis', async ({ page }) => {
    await connecter(page, 'admin');
    let decision: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/admin/avis': {
        avis: [{ id: 5, note: 4, criteres: { encadrement: 4, apprentissage: 4, ambiance: 5, engagements: 3 }, commentaire: 'Expérience positive.',
          auteur: 'Stagiaire · 2026', poste: 'Stage développeur Angular', publie_le: null, reponse: null, repondu_le: null,
          statut: 'en_attente', motif_refus: null, cree_le: '2026-12-01T08:00:00Z', entreprise: { id: 7, nom: 'Atelier Numérique Test' }, ecrit_par: 'Awa Test' }],
        en_attente: 1,
        criteres: { encadrement: 'Encadrement', apprentissage: 'Apprentissage', ambiance: 'Ambiance de travail', engagements: 'Respect des engagements' },
      },
      'PUT /api/admin/avis/5': (route) => {
        decision = route.request().postDataJSON();
        return { message: 'Avis publié.' };
      },
    });
    await page.goto('/admin/avis');
    await expect(page.getByText('Expérience positive.')).toBeVisible();
    await page.getByRole('button', { name: 'Publier' }).click();
    await expect(page.getByText('Expérience positive.')).toHaveCount(0);
    expect(decision).toEqual({ decision: 'publier' });
  });
});
