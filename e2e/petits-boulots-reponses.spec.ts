import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot A3.3 : répondre à un petit boulot, retenir, numéros partagés, terminer, annuler, se désister. */
const OFFRE = {
  id: 31, titre: 'Aide pour un déménagement', description: 'Porter des cartons du 2e étage jusqu\'au camion, samedi matin.',
  type: 'petit_boulot', categorie: 'demenagement', pays: 'Guinée', mode_travail: 'sur_site', location: 'Conakry', quartier: 'Kaloum',
  debut_le: '2027-01-09T08:00:00+00:00', fin_le: '2027-01-09T12:00:00+00:00', nombre_personnes: 1, statut: 'en_attente', moderation: 'publiee',
  remuneration: 'montant', salaire: '100000.00', devise: 'GNF', salaire_periode: 'mission', duree: '4 h', date_debut: '2027-01-09', date_fin: '2027-01-09',
  entreprise_id: null, entreprise: null, user_id: 12, entreprise_nom: 'Awa C.', publie_par: { nom: 'Awa C.', ville: 'Conakry', identite_verifiee: true },
  created_at: '2026-12-22T09:00:00Z',
};

const MISSION = {
  id: 31, titre: OFFRE.titre, description: OFFRE.description, categorie: 'demenagement', pays: 'Guinée', a_distance: false, ville: 'Conakry',
  quartier: 'Kaloum', debut_le: OFFRE.debut_le, fin_le: OFFRE.fin_le, nombre_personnes: 1, salaire: '100000.00', devise: 'GNF',
  salaire_periode: 'mission', etat: 'en_ligne', candidatures_count: 2, reponses_nouvelles: 2, retenues: 0, created_at: '2026-12-22T09:00:00+00:00',
};

const reponse = (id: number, nom: string, champs: Record<string, unknown> = {}) => ({
  id, status: 'vue', message: 'Bonjour, je suis disponible samedi matin et j\'ai déjà aidé à des déménagements.', a_cv: false, nom,
  ville: 'Conakry', telephone: null, message_publieur: null, retenue_le: null, terminee_le: null, annulee_le: null, annulee_par: null,
  motif_annulation: null, created_at: '2026-12-22T10:00:00+00:00', ...champs,
});

test.describe('Candidat : répondre à un petit boulot', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'etudiant');
  });

  test('court message obligatoire, téléphone demandé s\'il manque, CV facultatif', async ({ page }) => {
    let envoye: string | null = null;
    await simuler(page, {
      'GET /api/public/offres/31': OFFRE,
      'GET /api/profile': { prenom: 'Moussa', nom: 'Bah', telephone: null, a_un_cv: true },
      'GET /api/candidature': [],
      'POST /api/petits-boulots/31/postuler': (route) => {
        envoye = route.request().postData();
        return { statut: 201, corps: { message: 'Votre réponse est envoyée. Vous serez prévenu ou prévenue par email.' } };
      },
    });
    await page.goto('/dashboardetudiant/offres/31/postuler');
    await expect(page.getByRole('heading', { name: 'Proposer mon aide' })).toBeVisible();
    // Pas de lettre de motivation ni de CV obligatoire
    await expect(page.getByText('Lettre de motivation')).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'Sans CV' })).toBeChecked();

    await page.getByRole('button', { name: 'Envoyer ma réponse' }).click();
    await expect(page.getByText('Écrivez un court message.')).toBeVisible();
    expect(envoye).toBeNull();

    await page.getByLabel('Votre message').fill('Je peux aider.');
    await page.getByRole('button', { name: 'Envoyer ma réponse' }).click();
    await expect(page.getByText('Minimum 20 caractères.')).toBeVisible();

    await page.getByLabel('Votre message').fill('Bonjour, je suis disponible samedi matin et j\'ai déjà aidé à des déménagements.');
    await page.getByLabel('Votre numéro de téléphone').fill('abc');
    await page.getByRole('button', { name: 'Envoyer ma réponse' }).click();
    await expect(page.getByText('Numéro de téléphone invalide (chiffres, espaces et + seulement).')).toBeVisible();
    expect(envoye).toBeNull();

    await page.getByLabel('Votre numéro de téléphone').fill('+224 620 00 00 02');
    await page.getByText('Mon CV enregistré').click();
    await page.getByRole('button', { name: 'Envoyer ma réponse' }).click();
    await expect(page).toHaveURL(/\/dashboardetudiant\/candidature$/);
    expect(envoye).toContain('name="message"');
    expect(envoye).toContain('+224 620 00 00 02');
    expect(envoye).toContain('name="cv_profil"');
  });

  test('retenu : le contact s\'affiche, puis se désister avec un motif', async ({ page }) => {
    let motif: string | null = null;
    let statut = 'retenue';
    await simuler(page, {
      'GET /api/candidature': () => [{
        id: '7', user_id: '5', offre_id: '31', lettre_motivation: 'Bonjour, je suis disponible samedi matin.', cv: null, cv_est_fichier: false,
        status: statut, retenue_le: '2026-12-22T11:00:00Z', annulee_par: statut === 'annulee' ? 'candidat' : null,
        annulee_le: statut === 'annulee' ? '2026-12-22T12:00:00Z' : null, motif_annulation: motif,
        contact: statut === 'retenue' ? { nom: 'Awa Camara', telephone: '+224 620 00 00 01' } : null,
        created_at: '2026-12-22T10:00:00Z', updated_at: '2026-12-22T11:00:00Z', offre: OFFRE,
      }],
      'PUT /api/petits-boulots/candidatures/7/desister': (route) => {
        motif = (route.request().postDataJSON() as { motif: string }).motif;
        statut = 'annulee';
        return { message: 'Vous vous êtes retiré ou retirée de la mission. La personne qui l\'a publiée est prévenue.', candidature: {} };
      },
    });
    await page.goto('/dashboardetudiant/candidature');
    const carte = page.locator('.carte-candidature');
    await expect(carte).toContainText('Petit boulot');
    await expect(carte).toContainText('Awa C.');
    await expect(carte.locator('.badge-statut')).toHaveText(/Retenue/);
    await expect(carte).toContainText('Vous êtes retenu ou retenue pour cette mission.');
    await expect(carte.getByRole('link', { name: '+224 620 00 00 01' })).toHaveAttribute('href', 'tel:+224620000001');
    await expect(carte.locator('.frise li').nth(2)).toHaveClass(/fait/);
    await expect(carte.getByRole('button', { name: 'Retirer' })).toHaveCount(0);

    await carte.getByRole('button', { name: 'Me désister' }).click();
    const fenetre = page.getByRole('alertdialog');
    await expect(fenetre).toContainText('Vous retirer de cette mission ?');
    await fenetre.getByRole('button', { name: 'Me désister' }).click();
    await expect(fenetre.getByText('Le motif doit faire au moins 10 caractères.')).toBeVisible();
    expect(motif).toBeNull();
    await fenetre.getByLabel('Motif').fill('Je suis malade et ne pourrai pas venir samedi.');
    await fenetre.getByRole('button', { name: 'Me désister' }).click();
    await expect(fenetre).toHaveCount(0);
    expect(motif).toBe('Je suis malade et ne pourrai pas venir samedi.');
    await expect(carte.locator('.badge-statut')).toHaveText(/Désistement/);
    await expect(carte).toContainText('Motif : Je suis malade');
    await expect(carte.getByText('+224 620 00 00 01')).toHaveCount(0);
  });

  test('page publique : « Proposer mon aide » puis « Voir ma réponse » une fois envoyée', async ({ page }) => {
    await simuler(page, {
      'GET /api/public/offres/31': OFFRE,
      'GET /api/candidature': [{ id: '7', offre_id: '31', status: 'en_attente', created_at: '2026-12-22T10:00:00Z', offre: OFFRE }],
    });
    await page.goto('/dashboardetudiant/offres/31');
    await expect(page.getByText('Vous avez déjà répondu à ce petit boulot')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Voir ma réponse' })).toBeVisible();
  });
});

test.describe('Personne qui publie : les réponses', () => {
  test('retenir partage le téléphone, refuser avec un message, annuler avec un motif', async ({ page }) => {
    await connecter(page, 'etudiant');
    const reponses = [reponse(1, 'Moussa B.'), reponse(2, 'Fanta D.', { a_cv: true })];
    const appels: string[] = [];
    await simuler(page, {
      'GET /api/identite': { verification: { statut: 'verifiee', type_piece: 'cni', motif: null, soumis_le: '2026-12-20T09:00:00Z', decide_le: '2026-12-21T09:00:00Z' },
        telephone_requis: false, types: { cni: 'Carte d\'identité' } },
      'GET /api/petits-boulots/mes': { petits_boulots: [MISSION], identite_verifiee: true,
        limites: { en_ligne: 1, max_en_ligne: 3, cette_semaine: 1, max_par_semaine: 5 }, categories: {} },
      'GET /api/petits-boulots/31/reponses': { petit_boulot: { id: 31, titre: OFFRE.titre, nombre_personnes: 1, debut_le: OFFRE.debut_le, fin_le: OFFRE.fin_le, commence: false },
        retenues: 0, reponses },
      'PUT /api/petits-boulots/reponses/1/retenir': () => {
        appels.push('retenir');
        return { message: 'Personne retenue. Son numéro est maintenant visible, et elle a reçu le vôtre par email.',
          reponse: reponse(1, 'Moussa Bah', { status: 'retenue', telephone: '+224 620 00 00 02', retenue_le: '2026-12-22T11:00:00Z' }) };
      },
      'PUT /api/petits-boulots/reponses/2/refuser': (route) => {
        appels.push('refuser:' + JSON.stringify(route.request().postDataJSON()));
        return { message: 'Réponse refusée. La personne est prévenue par email.', reponse: reponse(2, 'Fanta D.', { status: 'refusee', a_cv: true }) };
      },
      'PUT /api/petits-boulots/reponses/1/annuler': (route) => {
        appels.push('annuler:' + JSON.stringify(route.request().postDataJSON()));
        return { message: 'Participation annulée. La personne est prévenue par email.',
          reponse: reponse(1, 'Moussa B.', { status: 'annulee', annulee_par: 'publieur', motif_annulation: 'La date de la mission change.' }) };
      },
    });
    await page.goto('/dashboardetudiant/petits-boulots');
    const mission = page.locator('li.mission');
    await expect(mission.getByRole('button', { name: /2 réponses/ })).toContainText('2 nouvelles');
    await mission.getByRole('button', { name: /2 réponses/ }).click();
    await expect(mission.locator('.pastille-nouvelles')).toHaveCount(0);
    const panneau = mission.locator('.panneau-reponses');
    await expect(panneau).toContainText('Encore 1 place.');
    await expect(panneau.locator('.reponse')).toHaveCount(2);
    await expect(panneau.locator('.lien-tel')).toHaveCount(0);
    await expect(panneau.locator('.reponse').nth(1).getByRole('button', { name: 'CV' })).toBeVisible();

    // Retenir : confirmation, puis le téléphone apparaît ; plus de place pour la deuxième personne
    await panneau.locator('.reponse').first().getByRole('button', { name: 'Retenir' }).click();
    const fenetre = page.getByRole('alertdialog');
    await expect(fenetre).toContainText('Vos numéros de téléphone seront partagés');
    await fenetre.getByRole('button', { name: 'Retenir' }).click();
    await expect(panneau.locator('.reponse').first()).toContainText('Moussa Bah');
    await expect(panneau.getByRole('link', { name: '+224 620 00 00 02' })).toHaveAttribute('href', 'tel:+224620000002');
    await expect(panneau).toContainText('Toutes les places sont prises.');
    await expect(panneau.locator('.reponse').nth(1).getByRole('button', { name: 'Retenir' })).toHaveCount(0);
    await expect(mission).toContainText('1 sur 1 retenues');
    await expect(mission.getByRole('button', { name: 'Modifier' })).toHaveCount(0);

    // Refuser avec un message facultatif
    await panneau.locator('.reponse').nth(1).getByRole('button', { name: 'Refuser' }).click();
    await page.getByRole('alertdialog').getByLabel('Message').fill('Merci, nous avons trouvé.');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Refuser' }).click();
    await expect(panneau.locator('.reponse').nth(1).locator('.badge-statut')).toHaveText(/Refusée/);

    // Annuler : motif obligatoire
    await panneau.locator('.reponse').first().getByRole('button', { name: 'Annuler sa participation' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Annuler sa participation' }).click();
    await expect(page.getByRole('alertdialog').getByText('Le motif doit faire au moins 10 caractères.')).toBeVisible();
    await page.getByRole('alertdialog').getByLabel('Motif').fill('La date de la mission change.');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Annuler sa participation' }).click();
    await expect(panneau.locator('.reponse').first().locator('.badge-statut')).toHaveText(/Annulée/);
    await expect(panneau.locator('.reponse').first()).toContainText('Motif de l\'annulation : La date de la mission change.');
    await expect(panneau.locator('.lien-tel')).toHaveCount(0);

    expect(appels).toEqual(['retenir', 'refuser:{"message":"Merci, nous avons trouvé."}', 'annuler:{"motif":"La date de la mission change."}']);
  });

  test('entreprise : mission commencée -> « Mission terminée »', async ({ page }) => {
    await connecter(page, 'entreprise');
    let termine = false;
    await simuler(page, {
      'GET /api/petits-boulots/mes': { petits_boulots: [{ ...MISSION, etat: 'commence', candidatures_count: 1, reponses_nouvelles: 0, retenues: 1 }],
        identite_verifiee: true, limites: null, categories: {} },
      'GET /api/petits-boulots/31/reponses': () => ({ petit_boulot: { id: 31, titre: OFFRE.titre, nombre_personnes: 1, debut_le: OFFRE.debut_le, fin_le: OFFRE.fin_le, commence: true },
        retenues: 1, reponses: [reponse(1, 'Moussa Bah', { status: termine ? 'terminee' : 'retenue', telephone: '+224 620 00 00 02' })] }),
      'PUT /api/petits-boulots/reponses/1/terminer': () => {
        termine = true;
        return { message: 'Mission terminée pour cette personne.', reponse: reponse(1, 'Moussa Bah', { status: 'terminee', telephone: '+224 620 00 00 02' }) };
      },
    });
    await page.goto('/entreprisedashboard/petits-boulots');
    await page.getByRole('button', { name: /1 réponse/ }).click();
    const panneau = page.locator('.panneau-reponses');
    await expect(panneau).toContainText('La mission a commencé');
    await panneau.getByRole('button', { name: 'Mission terminée' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Mission terminée' }).click();
    await expect(panneau.locator('.badge-statut')).toHaveText(/Mission terminée/);
    await expect(panneau.getByRole('button', { name: 'Annuler sa participation' })).toHaveCount(0);
  });
});
