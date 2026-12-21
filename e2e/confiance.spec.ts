import { expect, test } from '@playwright/test';
import { connecter, OFFRES, simuler } from './outils';

/**
 * Lot Confiance : rémunération claire, règle d'or, signalement d'une offre
 * et page admin « Signalements ».
 */
test.describe('Confiance', () => {
  const OFFRE_SALAIRE = { ...OFFRES[1], remuneration: 'montant', salaire: '450000.00', salaire_max: '600000.00', salaire_periode: 'mois', moderation: 'publiee' };

  test('offre : salaire clair, règle d\'or et signalement réservé aux personnes connectées', async ({ page }) => {
    await simuler(page, { 'GET /api/public/offres/102': OFFRE_SALAIRE });
    await page.goto('/offres/102');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Comptable junior');
    await expect(page.locator('.bandeau')).toContainText(/450\s000 à 600\s000 FCFA par mois/);
    await expect(page.getByText('Sur EmploiStage, on ne paie jamais pour postuler.', { exact: false })).toBeVisible();
    // Sans compte : le lien mène à la connexion puis revient sur l'offre
    const lien = page.getByRole('link', { name: 'Signaler cette offre' });
    await expect(lien).toHaveAttribute('href', /\/connexion\?returnUrl=%2Foffres%2F102/);
    await expect(page.getByText('Connectez-vous pour signaler une offre.')).toBeVisible();
  });

  test('signaler une offre : motif, précision et envoi', async ({ page }) => {
    await connecter(page, 'etudiant');
    let envoi: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/public/offres/101': OFFRES[0],
      'POST /api/offres/101/signaler': (route) => {
        envoi = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Merci, votre signalement a été envoyé. Notre équipe va vérifier cette offre.' } };
      },
    });
    await page.goto('/offres/101');
    // Ancienne offre sans rémunération indiquée
    await expect(page.locator('.bandeau')).toContainText('Non précisé');
    await page.getByRole('button', { name: 'Signaler cette offre' }).click();
    const fenetre = page.getByRole('dialog', { name: 'Signaler cette offre' });
    await expect(fenetre).toBeVisible();
    await fenetre.getByRole('button', { name: 'Envoyer le signalement' }).click();
    await expect(fenetre.getByRole('alert')).toHaveText('Choisissez ce qui ne va pas.');
    await fenetre.getByText('Autre', { exact: true }).click();
    await fenetre.getByRole('button', { name: 'Envoyer le signalement' }).click();
    await expect(fenetre.getByRole('alert')).toHaveText('Expliquez en quelques mots ce qui ne va pas.');
    expect(envoi).toBeNull();
    await fenetre.getByLabel('Précision').fill('On me demande de payer une formation avant le stage.');
    await fenetre.getByRole('button', { name: 'Envoyer le signalement' }).click();
    await expect.poll(() => envoi).toEqual({ motif: 'autre', precision: 'On me demande de payer une formation avant le stage.' });
    await expect(fenetre).toHaveCount(0);
    await expect(page.getByText('Merci, vous avez signalé cette offre.', { exact: false })).toBeVisible();
  });

  test('publier : rémunération obligatoire, fourchette cohérente et offre mise en vérification', async ({ page }) => {
    await connecter(page, 'entreprise');
    let envoi: Record<string, unknown> | null = null;
    await simuler(page, {
      'POST /api/offre': (route) => {
        envoi = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Votre offre est enregistrée. Notre équipe la vérifie avant sa mise en ligne (sous 24 h).', offre: { id: 130 }, en_verification: true } };
      },
    });
    await page.goto('/entreprisedashboard/ajoutoffre');
    // « Non rémunéré » n'existe que pour un stage
    await expect(page.locator('label[for=remuneration-non_remunere]')).toBeVisible();
    await page.locator('label[for=type-emploi]').click();
    await expect(page.locator('label[for=remuneration-non_remunere]')).toHaveCount(0);
    await page.getByLabel('Titre de l\'offre').fill('Comptable junior');
    await page.locator('#pays').fill('sene');
    await page.keyboard.press('Enter');
    await page.locator('#location').fill('Dakar');
    await page.locator('#date_debut').fill('2027-01-10');
    await page.locator('#date_fin').fill('2027-03-10');
    await page.locator('#duree').fill('CDI');
    await page.locator('#description').fill('Tenue de la comptabilité et préparation des déclarations.');
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect(page.getByText('Indiquez la rémunération', { exact: false })).toBeVisible();
    // Montant : le haut de la fourchette ne peut pas être plus bas
    await page.locator('label[for=remuneration-montant]').click();
    await page.locator('#salaire').fill('600000');
    await page.locator('#salaire_max').fill('450000');
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect(page.getByText('Le haut de la fourchette doit être supérieur au montant.')).toBeVisible();
    expect(envoi).toBeNull();
    await page.locator('#salaire_max').fill('800000');
    await expect(page.locator('#devise')).toHaveValue('XOF');
    await page.getByRole('button', { name: /Publier l'offre/ }).click();
    await expect.poll(() => envoi).not.toBeNull();
    expect(envoi).toMatchObject({ type: 'emploi', remuneration: 'montant', salaire: 600000, salaire_max: 800000, salaire_periode: 'mois', devise: 'XOF' });
    await expect(page.getByText('Notre équipe la vérifie avant sa mise en ligne', { exact: false })).toBeVisible();
  });

  test('admin : décider sur une offre signalée et gérer les signaux d\'arnaque', async ({ page }) => {
    await connecter(page, 'admin');
    let decision: Record<string, unknown> | null = null;
    let signaux: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/admin/signalements': {
        offres: [{
          id: 130, titre: 'Agent de saisie', type: 'emploi', description: 'Frais de dossier : 100 000 GNF.', recruteur: 'Société Fictive',
          entreprise: { id: 9, user_id: 40, statut: 'valider', offres_retirees: 1, signalements_recus: 3 },
          moderation: 'en_verification', moderation_motif: 'Détection automatique : « frais de dossier »', moderation_decision: null,
          moderation_decide_le: null, created_at: '2026-12-20T08:00:00Z',
          signalements: [{ id: 1, motif: 'demande_argent', libelle: "Demande d'argent", precision: 'On m\'a demandé 100 000 GNF.', statut: 'en_attente',
            auteur: 'candidat@exemple.test', created_at: '2026-12-20T09:00:00Z' }],
        }],
      },
      'POST /api/admin/signalements/130/decision': (route) => {
        decision = route.request().postDataJSON();
        return { message: "L'offre est retirée et l'entreprise suspendue." };
      },
      'GET /api/admin/signaux-arnaque': { signaux: ['frais de dossier', 'argent facile'], defauts: ['frais de dossier', 'argent facile', 'western union'] },
      'PUT /api/admin/signaux-arnaque': (route) => {
        signaux = route.request().postDataJSON();
        return { message: 'Liste des signaux enregistrée.', signaux: (signaux as { signaux: string[] }).signaux };
      },
    });
    await page.goto('/admin/signalements');
    await expect(page.getByRole('heading', { name: 'Signalements', level: 2 })).toBeVisible();
    await expect(page.getByText('Détection automatique : « frais de dossier »')).toBeVisible();
    await expect(page.getByText('« On m\'a demandé 100 000 GNF. »')).toBeVisible();
    // Suspendre demande un motif, envoyé à l'entreprise
    await page.getByRole('button', { name: /Suspendre l'entreprise/ }).click();
    const confirmer = page.getByRole('button', { name: 'Confirmer la suspension' });
    await expect(confirmer).toBeDisabled();
    await page.getByLabel(/Motif de la suspension/).fill('Demande d\'argent aux candidats.');
    await confirmer.click();
    await expect.poll(() => decision).toEqual({ decision: 'suspendre', motif: 'Demande d\'argent aux candidats.' });
    await expect(page.getByText('Aucune offre à vérifier pour le moment.')).toBeVisible();

    // Liste des signaux
    await page.getByRole('tab', { name: 'Signaux d\'arnaque' }).click();
    const champ = page.getByLabel(/Un signal par ligne/);
    await expect(champ).toHaveValue('frais de dossier\nargent facile');
    await page.getByRole('button', { name: 'Remettre la liste de départ' }).click();
    await expect(champ).toHaveValue('frais de dossier\nargent facile\nwestern union');
    await champ.fill('frais de dossier\n\nFrais de dossier\npayer pour postuler');
    await page.getByRole('button', { name: 'Enregistrer la liste' }).click();
    await expect.poll(() => signaux).toEqual({ signaux: ['frais de dossier', 'payer pour postuler'] });
  });
});
