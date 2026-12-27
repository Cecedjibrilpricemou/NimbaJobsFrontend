import { expect, test } from '@playwright/test';
import { connecter, OFFRES, simuler } from './outils';

/** Lots C1 à C4 « Cabinets » : compte cabinet, mandats des clients. */
const TOUTES = ['offres', 'candidatures', 'decider', 'stages', 'profil', 'membres', 'abonnement', 'historique', 'bureau', 'bureau_gerer', 'mandats'];
const droits = (cabinet: boolean, permissions = TOUTES) => ({
  proprietaire: true, role: 'proprietaire', libelle_role: 'Propriétaire', permissions, lecture_seule: false, entreprise: 'Kaloum RH', cabinet,
});
const EQUIPE = [{ id: 1, nom: 'Mariama Bah', role: 'Propriétaire' }];
const mandat = (extra = {}) => ({
  id: 7, numero: 1, reference: 'M-1', client: { id: 3, nom: 'Banque du Golfe' }, poste: 'Chargé de clientèle', nombre_postes: 3,
  lieu: 'Conakry', type_contrat: 'cdi', date_limite: '2027-02-01', conditions: 'Licence en gestion', statut: 'ouvert', en_retard: false,
  jours_restants: 5, responsable: { id: 1, nom: 'Mariama Bah', actif: true }, cree_le: '2027-01-15T10:00:00Z', cloture_le: null, ...extra,
});
const liste = (mandats = [mandat()]) => ({ mandats, clients: [{ id: 3, nom: 'Banque du Golfe' }], equipe: EQUIPE, statuts: {}, contrats: [] });

test.describe('Cabinets : compte cabinet et mandats', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('activer le compte cabinet dans les paramètres : le menu affiche Mandats', async ({ page }) => {
    let cabinet = false;
    let envoi: unknown;
    await simuler(page, {
      'GET /api/entreprise/me/droits': () => droits(cabinet),
      'GET /api/entreprise/parame': { nom_entreprise: 'Kaloum RH', secteur_activite: 'Ressources humaines', contact: 'Mariama Bah', localisation: 'Conakry', email: 'rh@kaloum.test' },
      'PUT /api/entreprise/me/cabinet': (route) => {
        envoi = route.request().postDataJSON();
        cabinet = true;
        return { message: 'Compte cabinet activé : les pages Mandats sont ajoutées au menu.', cabinet: true };
      },
    });
    await page.goto('/entreprisedashboard/parametre');
    const menu = page.getByRole('navigation').first();
    await expect(page.getByRole('link', { name: 'Mandats' })).toHaveCount(0);
    await page.getByLabel('Je recrute pour des clients (compte cabinet)').check();
    await expect.poll(() => envoi).toEqual({ actif: true });
    await expect(page.getByText('Compte cabinet activé', { exact: false }).first()).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Mandats' })).toBeVisible();
    await expect(page.getByLabel('Je recrute pour des clients (compte cabinet)')).toBeChecked();
  });

  test('créer un mandat pour un nouveau client puis le marquer pourvu', async ({ page }) => {
    let cree: Record<string, unknown> | undefined;
    let statut: unknown;
    const recherches: string[] = [];
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(true),
      'GET /api/entreprise/me/mandats': (route) => { recherches.push(new URL(route.request().url()).search); return liste(); },
      'POST /api/entreprise/me/mandats': (route) => {
        cree = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Mandat créé.', mandat: mandat({ id: 8, reference: 'M-2', poste: 'Comptable', client: { id: 4, nom: 'ONG Santé Plus' } }) } };
      },
      'GET /api/entreprise/me/mandats/8': { mandat: mandat({ id: 8, reference: 'M-2', poste: 'Comptable', client: { id: 4, nom: 'ONG Santé Plus' } }) },
      'PUT /api/entreprise/me/mandats/8': (route) => {
        statut = route.request().postDataJSON();
        return { message: 'Mandat enregistré.', mandat: mandat({ id: 8, reference: 'M-2', poste: 'Comptable', statut: 'pourvu', jours_restants: null }) };
      },
    });
    await page.goto('/entreprisedashboard/mandats');
    const ligne = page.locator('[data-test=mandat]');
    await expect(ligne).toHaveCount(1);
    await expect(ligne).toContainText('M-1 · Chargé de clientèle');
    await expect(ligne).toContainText('Banque du Golfe');
    await expect(ligne).toContainText('5 jours restants');
    expect(recherches[0]).toContain('statut=en_cours');

    await page.getByRole('button', { name: 'Nouveau mandat' }).click();
    const form = page.locator('[data-test=formulaire-mandat]');
    await expect(form.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    await form.getByLabel('Client').selectOption({ label: '+ Nouveau client' });
    await form.getByLabel('Nom du nouveau client').fill('ONG Santé Plus');
    await form.getByLabel('Poste à pourvoir').fill('Comptable');
    await form.getByLabel('Nombre de personnes').fill('2');
    await form.getByLabel('Contrat').selectOption({ label: 'CDD' });
    await form.getByRole('button', { name: 'Enregistrer' }).click();
    await expect.poll(() => cree).toEqual(expect.objectContaining({ nouveau_client: 'ONG Santé Plus', poste: 'Comptable', nombre_postes: 2, type_contrat: 'cdd' }));
    await expect(page).toHaveURL(/\/entreprisedashboard\/mandats\/8$/);
    await expect(page.getByRole('heading', { name: 'M-2 · Comptable' })).toBeVisible();
    await expect(page.getByText('ONG Santé Plus')).toBeVisible();

    await page.getByRole('button', { name: 'Marquer pourvu' }).click();
    await expect.poll(() => statut).toEqual({ statut: 'pourvu' });
    await expect(page.locator('[data-test=statut-mandat]')).toHaveText('Pourvu');
    await expect(page.getByRole('button', { name: 'Rouvrir' })).toBeVisible();
  });

  test('publier une offre confidentielle depuis la fiche du mandat', async ({ page }) => {
    let envoi: Record<string, unknown> | undefined;
    const offres: unknown[] = [];
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(true),
      'GET /api/entreprise/me/mandats/7': () => ({ mandat: mandat({ offres_count: offres.length, candidatures_count: 0 }), offres }),
      'GET /api/entreprise/me/mandats': liste([mandat(), mandat({ id: 9, reference: 'M-3', poste: 'Ancien poste', statut: 'pourvu' })]),
      'POST /api/offre': (route) => {
        envoi = route.request().postDataJSON();
        offres.push({ id: 55, titre: 'Assistant marketing', statut: 'ouvert', type: 'stage', client_confidentiel: true, date_fin: '2027-03-10', candidatures_count: 0 });
        return { statut: 201, corps: { message: 'Offre publiée.', offre: { id: 55 } } };
      },
    });
    await page.goto('/entreprisedashboard/mandats/7');
    await expect(page.getByText('Aucune offre pour ce mandat', { exact: false })).toBeVisible();
    await page.getByRole('link', { name: 'Publier une offre pour ce mandat' }).click();
    await expect(page).toHaveURL(/ajoutoffre\?mandat=7$/);
    const choix = page.getByLabel('Pour quel mandat ?');
    await expect(choix).toHaveValue('7');
    // Un mandat clôturé n'est pas proposé
    await expect(choix.locator('option')).toHaveCount(2);
    await page.getByLabel('Client confidentiel').check();
    await expect(page.getByText('Recrute pour un client confidentiel', { exact: false })).toBeVisible();

    await page.getByLabel('Titre de l\'offre').fill('Assistant marketing');
    await page.locator('#pays').fill('guin');
    await page.keyboard.press('Enter');
    await page.locator('#location').fill('Conakry');
    await page.locator('#date_debut').fill('2027-01-10');
    await page.locator('#date_fin').fill('2027-03-10');
    await page.locator('#duree').fill('3 mois');
    await page.locator('#description').fill('Participer aux campagnes de communication et aux réseaux sociaux du client.');
    await page.locator('label[for=remuneration-a_negocier]').click();
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect.poll(() => envoi).toEqual(expect.objectContaining({ mandat_id: 7, client_confidentiel: true }));
    await expect(page).toHaveURL(/\/entreprisedashboard\/mandats\/7$/);
    const ligne = page.locator('[data-test=offre-mandat]');
    await expect(ligne).toHaveCount(1);
    await expect(ligne).toContainText('Assistant marketing');
    await expect(ligne).toContainText('Client confidentiel');
  });

  test('page publique : client confidentiel ou nommé', async ({ page }) => {
    await simuler(page, {
      'GET /api/public/offres/101': { ...OFFRES[0], mandat_id: 7, client_confidentiel: true, pour_client: { confidentiel: true, nom: null }, reactivite: null },
      'GET /api/public/offres/102': { ...OFFRES[1], mandat_id: 8, pour_client: { confidentiel: false, nom: 'Banque du Golfe' }, reactivite: null },
    });
    await page.goto('/offres/101');
    await expect(page.locator('[data-test=pour-client]')).toHaveText(/Recrute pour un client confidentiel/);
    await page.goto('/offres/102');
    await expect(page.locator('[data-test=pour-client]')).toHaveText(/Recrute pour le compte de Banque du Golfe/);
  });

  test('compte non cabinet : la page Mandats renvoie vers les paramètres', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(false),
      'GET /api/entreprise/me/mandats': { statut: 403, corps: { message: 'Cette page est réservée aux comptes cabinet. Activez le compte cabinet dans les paramètres.', cabinet_requis: true } },
    });
    await page.goto('/entreprisedashboard/mandats');
    await expect(page.getByText('Cette page est réservée aux comptes cabinet.', { exact: false })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ouvrir les paramètres' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Mandats' })).toHaveCount(0);
  });
});

/** Lot C3 : liste courte avec l'accord de la personne candidate, avis du client par lien */
const presentation = (extra = {}) => ({
  id: 31, candidature_id: 55, candidat: 'Fanta Camara', offre: 'Chargé de clientèle', statut: 'en_attente_accord', note_cabinet: 'Très bon contact',
  accord_le: null, decision_le: null, avis_client: null, cree_le: '2027-01-17T10:00:00Z', ...extra,
});

test.describe('Cabinets : liste courte', () => {
  test('ajouter une candidature à la liste courte et créer le lien du client', async ({ page }) => {
    await connecter(page, 'entreprise');
    let ajout: unknown;
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(true),
      'GET /api/entreprise/me/mandats': liste(),
      'GET /api/entreprise/me/mandats/7': {
        mandat: mandat(), offres: [], lien_client: { actif: false, expire_le: null },
        presentations: [presentation({ id: 30, candidature_id: 54, candidat: 'Alpha Diallo', statut: 'retenu', avis_client: 'À rencontrer mardi' })],
        candidatures_disponibles: [{ id: 55, candidat: 'Fanta Camara', offre: 'Chargé de clientèle', status: 'vue' }],
      },
      'POST /api/entreprise/me/mandats/7/presentations': (route) => {
        ajout = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Ajoutée à la liste courte. La personne doit donner son accord avant que le client voie son profil.', presentation: presentation() } };
      },
      'POST /api/entreprise/me/mandats/7/lien-client': { statut: 201, corps: { message: 'Lien créé.', url: 'http://localhost/client/mandat/abc',
        lien_client: { actif: true, expire_le: '2027-02-16T10:00:00Z' } } },
    });
    await page.goto('/entreprisedashboard/mandats/7');
    const bloc = page.locator('[data-test=liste-courte]');
    await expect(bloc.locator('[data-test=presentation]')).toHaveCount(1);
    await expect(bloc.locator('[data-test=avis-client]')).toContainText('À rencontrer mardi');

    await bloc.getByLabel('Candidature à présenter').selectOption({ label: 'Fanta Camara — Chargé de clientèle' });
    await bloc.getByLabel('Note pour le client (facultatif)').fill('Très bon contact');
    await bloc.getByRole('button', { name: 'Demander l\'accord' }).click();
    await expect.poll(() => ajout).toEqual({ candidature_id: 55, note: 'Très bon contact' });
    await expect(bloc.locator('[data-test=presentation]')).toHaveCount(2);
    await expect(bloc.locator('[data-test=statut-presentation]').nth(1)).toHaveText('En attente de l\'accord');
    await expect(bloc.getByLabel('Candidature à présenter')).toHaveCount(0);

    await bloc.locator('[data-test=creer-lien-client]').click();
    await expect(bloc.locator('[data-test=url-client]')).toHaveValue('http://localhost/client/mandat/abc');
  });

  test('la personne candidate donne puis retire son accord', async ({ page }) => {
    await connecter(page, 'etudiant');
    const reponses: unknown[] = [];
    const demande = { id: 31, statut: 'en_attente_accord', poste: 'Chargé de clientèle', offre: 'Chargé de clientèle', cabinet: 'Kaloum RH',
      client: null, client_confidentiel: true, cree_le: '2027-01-17T10:00:00Z', accord_le: null };
    await simuler(page, {
      'GET /api/presentations': { presentations: [demande] },
      'PUT /api/presentations/31': (route) => {
        const corps = route.request().postDataJSON() as { accord: boolean };
        reponses.push(corps);
        return corps.accord
          ? { message: 'Merci : le cabinet peut maintenant présenter votre candidature au client.', presentation: { ...demande, statut: 'presente', accord_le: '2027-01-18T10:00:00Z' } }
          : { message: 'C\'est noté : votre profil ne sera pas montré au client.', presentation: { ...demande, statut: 'accord_refuse' } };
      },
    });
    await page.goto('/dashboardetudiant/presentations');
    const ligne = page.locator('[data-test=demande]');
    await expect(ligne).toContainText('Kaloum RH souhaite présenter votre candidature « Chargé de clientèle » à un client confidentiel.');
    await ligne.getByRole('button', { name: 'J\'accepte' }).click();
    await expect(ligne.locator('[data-test=etat-demande]')).toContainText('Accord donné le');
    await ligne.getByRole('button', { name: 'Retirer mon accord' }).click();
    await expect(ligne.locator('[data-test=etat-demande]')).toContainText('le client ne voit pas votre profil');
    expect(reponses).toEqual([{ accord: true }, { accord: false }]);
  });

  test('le client voit la liste courte sans contacts et donne son avis', async ({ page }) => {
    let avis: unknown;
    const jeton = 'a'.repeat(48);
    const personne = { id: 31, candidat: 'Fanta Camara', anonyme: false, niveau_etude: 'Licence', competences: ['Accueil', 'Excel'],
      note_cabinet: 'Très bon contact', a_cv: true, statut: 'presente', avis_client: null, decision_le: null };
    await simuler(page, {
      [`GET /api/public/mandat-client/${jeton}`]: { cabinet: 'Kaloum RH', client: 'Banque du Golfe', expire_le: '2027-02-16T10:00:00Z',
        mandat: { reference: 'M-1', poste: 'Chargé de clientèle', nombre_postes: 2, lieu: 'Conakry', type_contrat: 'cdi', date_limite: null },
        presentations: [personne] },
      [`PUT /api/public/mandat-client/${jeton}/presentations/31`]: (route) => {
        avis = route.request().postDataJSON();
        return { message: 'Avis enregistré. Le cabinet est prévenu.', presentation: { ...personne, statut: 'retenu', avis_client: 'Disponible jeudi ?' } };
      },
    });
    await page.goto(`/client/mandat/${jeton}`);
    await expect(page.getByRole('heading', { name: 'Chargé de clientèle' })).toBeVisible();
    await expect(page.getByText('Proposé par Kaloum RH')).toBeVisible();
    const carte = page.locator('[data-test=personne-client]');
    await expect(carte).toContainText('Fanta Camara');
    await expect(carte).toContainText('Excel');
    await expect(carte.locator('[data-test=cv-client]')).toHaveAttribute('href', new RegExp(`/public/mandat-client/${jeton}/presentations/31/cv$`));
    await carte.locator('[data-test=avis-texte]').fill('Disponible jeudi ?');
    await carte.locator('[data-test=rencontrer]').click();
    await expect.poll(() => avis).toEqual({ decision: 'retenu', avis: 'Disponible jeudi ?' });
    await expect(carte.getByText('À rencontrer', { exact: true })).toBeVisible();
  });

  test('lien du client expiré', async ({ page }) => {
    const jeton = 'b'.repeat(48);
    await simuler(page, { [`GET /api/public/mandat-client/${jeton}`]: { statut: 404, corps: { message: 'Ce lien n\'est plus valable.' } } });
    await page.goto(`/client/mandat/${jeton}`);
    await expect(page.getByRole('heading', { name: 'Lien plus valable' })).toBeVisible();
  });
});

/** Lot C4 : tableau de bord du cabinet et Pass Cabinet */
test.describe('Cabinets : tableau et Pass Cabinet', () => {
  test('tableau du cabinet : compteurs, échéances et derniers avis', async ({ page }) => {
    await connecter(page, 'entreprise');
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(true),
      'GET /api/entreprise/me/cabinet/tableau': {
        compteurs: { mandats_en_cours: 4, mandats_en_retard: 1, mandats_pourvus_90j: 2, clients_actifs: 3, accords_en_attente: 2, presentes: 1, a_rencontrer: 1 },
        echeances: [mandat({ en_retard: true, jours_restants: -2, date_limite: '2027-01-15' }), mandat({ id: 8, reference: 'M-2', poste: 'Comptable', jours_restants: 4 })],
        derniers_avis: [{ mandat_id: 7, mandat: 'M-1 · Chargé de clientèle', candidat: 'Fanta Camara', statut: 'retenu', avis_client: 'Disponible jeudi ?', decision_le: '2027-01-18T10:00:00Z' }],
        jours_echeance: 14,
      },
    });
    await page.goto('/entreprisedashboard/mandats');
    await page.getByRole('navigation').first().getByRole('link', { name: 'Tableau du cabinet' }).click();
    await expect(page).toHaveURL(/\/entreprisedashboard\/cabinet$/);
    await expect(page.locator('[data-test=en-retard]')).toHaveText('1');
    await expect(page.locator('[data-test=accords-attente]')).toHaveText('2');
    const echeances = page.locator('[data-test=echeance]');
    await expect(echeances).toHaveCount(2);
    await expect(echeances.first()).toContainText('En retard depuis le');
    await expect(echeances.nth(1)).toContainText('4 jours restants');
    await expect(page.locator('[data-test=dernier-avis]')).toContainText('Disponible jeudi ?');
  });

  test('Mon abonnement : le compte cabinet choisit le Pass Cabinet', async ({ page }) => {
    await connecter(page, 'entreprise');
    let demande: unknown;
    await simuler(page, {
      'GET /api/entreprise/me/droits': droits(true),
      'GET /api/entreprise/me/abonnement': {
        formule: 'gratuit', abonnement: null, prochain: null, credits: { solde: 0, lots: [] }, offres_ouvertes: 1, limite_gratuite: 3, demandes: [],
        tarifs: { pass: [{ formule: 'pro', mois: 6, prix: 300000, credits_inclus: 12 }, { formule: 'cabinet', mois: 6, prix: 2000000, credits_inclus: 60 }],
          packs: [], devise: 'GNF', limite_gratuite: 3, validite_credits_mois: 12, paiement: { orange_money: '+224 620 00 00 01', mtn: null, titulaire: 'Nimba Jobs' } },
      },
      'POST /api/entreprise/me/demandes': (route) => {
        demande = route.request().postDataJSON();
        return { statut: 422, corps: { message: 'Arrêt du test.' } };
      },
    });
    await page.goto('/entreprisedashboard/abonnement');
    const carte = page.locator('[data-test=formule-cabinet]');
    await expect(carte.getByRole('heading', { name: 'Pass Cabinet' })).toBeVisible();
    await expect(carte).toContainText('10 crédit(s) inclus par mois');
    await carte.getByRole('button', { name: /6 mois/ }).click();
    await expect.poll(() => demande).toEqual({ objet: 'pass', formule: 'cabinet', duree_mois: 6 });
  });

  test('admin : prix du Pass Cabinet dans Tarifs', async ({ page }) => {
    await connecter(page, 'admin');
    let envoi: Record<string, unknown> | undefined;
    await simuler(page, {
      'PUT /api/parametres': (route) => { envoi = route.request().postDataJSON(); return { parametres: { ...envoi } }; },
    });
    await page.goto('/admin/tarifs');
    await page.getByLabel('Pass Cabinet, 12 mois').fill('3 500 000');
    await page.getByLabel('Crédits inclus par mois, Cabinet').fill('12');
    await page.getByRole('button', { name: 'Enregistrer les tarifs' }).click();
    await expect.poll(() => envoi?.['prix_cabinet_12']).toBe(3500000);
    expect(envoi!['credits_par_mois_cabinet']).toBe(12);
    expect(envoi!['prix_cabinet_6']).toBeNull();
  });
});
