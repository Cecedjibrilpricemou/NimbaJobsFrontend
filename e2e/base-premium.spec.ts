import { expect, Page, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 3.1 premium : 3 offres gratuites, crédits, pass, paiement vérifié par l'équipe. */
const TARIFS = {
  pass: [
    { formule: 'pro', mois: 6, prix: 300000, credits_inclus: 12 },
    { formule: 'pro', mois: 12, prix: 500000, credits_inclus: 24 },
  ],
  packs: [{ credits: 5, prix: 100000 }],
  devise: 'GNF', limite_gratuite: 3, validite_credits_mois: 12,
  paiement: { orange_money: '+224 620 00 00 01', mtn: '+224 660 00 00 02', titulaire: 'Nimba Jobs SARL' },
};
const ETAT = {
  formule: 'gratuit', abonnement: null, prochain: null,
  credits: { solde: 2, lots: [{ restant: 2, expire_le: '2027-11-30T10:00:00Z', origine: 'offert' }] },
  offres_ouvertes: 3, limite_gratuite: 3, demandes: [],
};
const DEMANDE = {
  id: 41, objet: 'pass', formule: 'pro', duree_mois: 12, credits: null, montant: 500000, devise: 'GNF', reference: 'NJ-7KQ2M',
  operateur: null, numero_transaction: null, statut: 'a_payer', motif_refus: null, declaree_le: null, traitee_le: null, created_at: '2026-12-25T08:00:00Z',
};

async function remplirOffre(page: Page): Promise<void> {
  await page.getByLabel('Titre de l\'offre').fill('Assistant marketing');
  await page.locator('#pays').fill('guin');
  await page.keyboard.press('Enter');
  await page.locator('#location').fill('Conakry');
  await page.locator('#date_debut').fill('2027-01-10');
  await page.locator('#date_fin').fill('2027-03-10');
  await page.locator('#duree').fill('3 mois');
  await page.locator('#description').fill('Participer aux campagnes de communication et aux réseaux sociaux de l\'entreprise.');
  await page.locator('label[for=remuneration-a_negocier]').click();
}

test.describe('Formulaire d\'offre : limite des 3 offres gratuites', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('crédit à confirmer : l\'offre part avec utiliser_credit', async ({ page }) => {
    const envois: Record<string, unknown>[] = [];
    await simuler(page, {
      'POST /api/offre': (route) => {
        const corps = route.request().postDataJSON();
        envois.push(corps);
        return corps.utiliser_credit
          ? { statut: 201, corps: { message: 'Offre publiée.', offre: { id: 1 } } }
          : { statut: 422, corps: { code: 'credit_a_confirmer', message: 'Vous avez déjà 3 offres ouvertes : cette offre utilisera 1 crédit (il vous en reste 2).' } };
      },
      'GET /api/entreprise/me/offres': [],
    });
    await page.goto('/entreprisedashboard/ajoutoffre');
    await remplirOffre(page);
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect(page.getByText('cette offre utilisera 1 crédit (il vous en reste 2)', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Utiliser 1 crédit et publier' }).click();
    await expect.poll(() => envois.length).toBe(2);
    expect(envois[0]).not.toHaveProperty('utiliser_credit');
    expect(envois[1]['utiliser_credit']).toBe(true);
  });

  test('limite atteinte sans crédit : lien vers « Mon abonnement »', async ({ page }) => {
    await simuler(page, {
      'POST /api/offre': { statut: 422, corps: { code: 'limite_offres', message: 'Avec l\'offre Gratuite, vous pouvez avoir 3 offres ouvertes en même temps. Achetez des crédits ou un pass pour en publier davantage.' } },
      'GET /api/entreprise/me/abonnement': { ...ETAT, credits: { solde: 0, lots: [] }, tarifs: TARIFS },
    });
    await page.goto('/entreprisedashboard/ajoutoffre');
    await remplirOffre(page);
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect(page.getByText('vous pouvez avoir 3 offres ouvertes en même temps', { exact: false })).toBeVisible();
    await page.getByRole('link', { name: 'Voir les crédits et les pass' }).click();
    await expect(page).toHaveURL(/\/entreprisedashboard\/abonnement$/);
    await expect(page.getByRole('heading', { name: 'Mon abonnement' })).toBeVisible();
  });
});

test.describe('Mon abonnement', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('choisir un pass, voir les numéros, déclarer le paiement', async ({ page }) => {
    const envois: { demande?: unknown; paiement?: unknown } = {};
    await simuler(page, {
      'GET /api/entreprise/me/abonnement': { ...ETAT, tarifs: TARIFS },
      'POST /api/entreprise/me/demandes': (route) => {
        envois.demande = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Demande créée.', demande: DEMANDE, paiement: TARIFS.paiement } };
      },
      'POST /api/entreprise/me/demandes/41/paiement': (route) => {
        envois.paiement = route.request().postDataJSON();
        return { message: 'Merci ! Notre équipe vérifie votre paiement.', demande: { ...DEMANDE, statut: 'a_verifier', operateur: 'orange', numero_transaction: 'PP2612.1530.A12345' } };
      },
    });
    await page.goto('/entreprisedashboard/abonnement');
    await expect(page.locator('[data-test=formule]')).toHaveText('Gratuit');
    await expect(page.locator('[data-test=offres-ouvertes]')).toContainText('3 / 3');
    await expect(page.locator('[data-test=solde-credits]')).toHaveText('2');
    await expect(page.getByText('12 mois : vous économisez 100 000 GNF')).toBeVisible();

    await page.locator('[data-test=formule-pro]').getByRole('button', { name: /12 mois/ }).click();
    await expect.poll(() => envois.demande).toEqual({ objet: 'pass', formule: 'pro', duree_mois: 12 });
    const demande = page.locator('[data-test=demande]');
    await expect(demande).toContainText('NJ-7KQ2M');
    await expect(demande).toContainText('+224 620 00 00 01');
    await expect(demande).toContainText('500 000 GNF');

    const payer = demande.getByRole('button', { name: 'J\'ai payé' });
    await expect(payer).toBeDisabled();
    await demande.getByLabel('Orange Money').check();
    await demande.getByLabel(/Numéro de la transaction/).fill('PP2612.1530.A12345');
    await payer.click();
    await expect.poll(() => envois.paiement).toEqual({ operateur: 'orange', numero_transaction: 'PP2612.1530.A12345' });
    await expect(demande).toContainText('Paiement en vérification');
  });

  test('aucun tarif saisi : rien n\'est en vente', async ({ page }) => {
    await simuler(page, {
      'GET /api/entreprise/me/abonnement': { ...ETAT, tarifs: { ...TARIFS, pass: [], packs: [] } },
    });
    await page.goto('/entreprisedashboard/abonnement');
    await expect(page.getByText('Les tarifs ne sont pas encore disponibles.', { exact: false })).toBeVisible();
    await expect(page.locator('[data-test=formule-pro]')).toHaveCount(0);
  });
});

test.describe('Back-office : abonnements', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'admin');
  });

  const COMPTEURS = { demandes: 1, actifs: 0, bientot: 0 };
  const A_VERIFIER = { ...DEMANDE, statut: 'a_verifier', operateur: 'mtn', numero_transaction: 'MP261225.0930', declaree_le: '2026-12-25T09:30:00Z',
    nom_entreprise: 'Kaloum SARL', entreprise: { id: 3, user_id: 7 } };

  test('valider et refuser une demande', async ({ page }) => {
    const actions: string[] = [];
    let motif: unknown;
    await simuler(page, {
      'GET /api/admin/abonnements': { onglet: 'demandes', compteurs: COMPTEURS, lignes: [A_VERIFIER, { ...A_VERIFIER, id: 42, reference: 'NJ-9ZZ3P' }] },
      'POST /api/admin/demandes/41/valider': () => { actions.push('valider'); return { message: 'Paiement validé.' }; },
      'POST /api/admin/demandes/42/refuser': (route) => { motif = route.request().postDataJSON(); return { message: 'Demande refusée.' }; },
    });
    await page.goto('/admin/abonnements');
    const lignes = page.locator('[data-test=demande-admin]');
    await expect(lignes).toHaveCount(2);
    await expect(lignes.first()).toContainText('MP261225.0930');
    await lignes.first().getByRole('button', { name: /Paiement reçu : activer/ }).click();
    await expect.poll(() => actions).toEqual(['valider']);
    await expect(lignes).toHaveCount(1);

    await lignes.first().getByRole('button', { name: /Refuser/ }).click();
    const confirmer = lignes.first().getByRole('button', { name: 'Confirmer le refus' });
    await lignes.first().getByLabel(/Motif du refus/).fill('non');
    await expect(confirmer).toBeDisabled();
    await lignes.first().getByLabel(/Motif du refus/).fill('Aucun paiement reçu avec cette référence.');
    await confirmer.click();
    await expect.poll(() => motif).toEqual({ motif: 'Aucun paiement reçu avec cette référence.' });
  });

  test('tarifs : page à part du menu, alerte sans prix, prix et packs enregistrés', async ({ page }) => {
    let envoi: Record<string, unknown> | undefined;
    await simuler(page, {
      'GET /api/admin/abonnements': { onglet: 'demandes', compteurs: COMPTEURS, lignes: [] },
      'PUT /api/parametres': (route) => {
        envoi = route.request().postDataJSON();
        return { parametres: { ...envoi } };
      },
    });
    await page.goto('/admin/abonnements');
    await expect(page.getByRole('tab', { name: 'Demandes' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Tarifs' })).toHaveCount(0);
    const alerte = page.getByText('Aucun prix fixé : les entreprises ne peuvent rien commander.');
    await expect(alerte).toBeVisible();
    await page.getByRole('link', { name: 'Fixer les prix' }).click();
    await expect(page).toHaveURL(/\/admin\/tarifs$/);
    await expect(page.getByRole('heading', { name: 'Tarifs', level: 2 })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
    await page.getByLabel('Pass Pro, 12 mois').fill('500 000');
    await page.getByRole('button', { name: 'Ajouter un pack' }).click();
    await page.locator('#pack-c-0').fill('5');
    await page.locator('#pack-p-0').fill('100000');
    await page.getByLabel('Orange Money').fill('+224 620 00 00 01');
    await page.getByRole('button', { name: 'Enregistrer les tarifs' }).click();
    await expect.poll(() => envoi?.['prix_pro_12']).toBe(500000);
    expect(envoi!['prix_pro_6']).toBeNull();
    expect(envoi!['packs_credits']).toEqual([{ credits: 5, prix: 100000 }]);
    expect(envoi!['paiement_orange_money']).toBe('+224 620 00 00 01');
    await expect(alerte).toHaveCount(0);
  });

  test('fiche entreprise : offrir des crédits, journal', async ({ page }) => {
    let offre: unknown;
    await simuler(page, {
      'GET /api/admin/entreprises/7/dossier': {
        entreprise: { id: 3, nom_entreprise: 'Kaloum SARL', statut: 'valider', localisation: 'Conakry', forme_juridique: 'sarl', secteur_activite: 'Informatique' },
        compte: { email: 'contact@kaloum.test', email_verifie: true, inscrit_le: '2026-10-01T08:00:00Z' },
        formes: { sarl: 'SARL' }, pieces: [], champs_manquants: [], modifiable: false, historique: [],
      },
      'GET /api/admin/entreprises/7/abonnement': {
        ...ETAT, entreprise: { id: 3, nom_entreprise: 'Kaloum SARL', statut: 'valider' }, tarifs: TARIFS,
        journal: [{ id: 1, action: 'credits_offerts', details: { credits: 2, motif: 'Geste commercial' }, created_at: '2026-12-20T10:00:00Z', auteur: { id: 1, email: 'admin@exemple.test' } }],
      },
      'POST /api/admin/entreprises/7/credits': (route) => { offre = route.request().postDataJSON(); return { message: 'Crédits offerts.', ...ETAT }; },
    });
    await page.goto('/admin/entreprises/7');
    const fiche = page.locator('[data-test=fiche-abonnement]');
    await expect(fiche).toContainText('2 crédit(s)');
    await fiche.getByText('Journal (1)').click();
    await expect(fiche).toContainText('Crédits offerts — 2 crédits · Geste commercial');
    await fiche.getByRole('button', { name: 'Offrir des crédits' }).click();
    await fiche.getByLabel('Nombre de crédits').fill('10');
    await fiche.getByLabel(/Motif/).fill('Partenaire du salon de l\'emploi');
    await fiche.getByRole('button', { name: 'Offrir', exact: true }).click();
    await expect.poll(() => offre).toEqual({ quantite: 10, motif: 'Partenaire du salon de l\'emploi' });
  });
});
