import { expect, test } from '@playwright/test';
import { BOURSE, connecter, simuler } from './outils';

/** Collecte automatique (I1) : sources officielles et annonces à valider dans le back-office. */
const SOURCE = {
  id: 1, nom: 'ReliefWeb (ONU) - Guinée', url: 'https://reliefweb.int/jobs/rss.xml?advanced-search=%28C110%29', format: 'rss',
  type_offre: 'emploi', pays: 'Guinée', active: true, collectee_le: '2026-12-29T04:00:00Z', dernieres_nouvelles: 2,
  derniere_erreur: null, a_valider: 2, publiees: 0,
};

const annonce = (id: number, champs: Record<string, unknown> = {}) => ({
  id, lien: `https://reliefweb.int/job/${id}/poste`, titre: 'Chargé de projet WASH', organisme: 'UNICEF', type: 'emploi', pays: 'Guinée',
  location: null, date_limite: '2027-01-15', resume: 'Coordonner les activités du projet.', statut: 'a_valider', signaux: null,
  offre_id: null, created_at: '2026-12-29T04:00:00Z', decide_le: null, source: { id: 1, nom: SOURCE.nom }, ...champs,
});

const ETAT_IA = {
  cle_presente: true, modele: 'claude-opus-5-6', modeles: ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6'],
  limite_jour: 100, budget_mois: 5, lectures_jour: 3, lectures_mois: 12, cout_mois: 0.42, budget_restant: 4.58, en_cours: 0,
};

const page1 = (data: unknown[]) => ({ data, current_page: 1, last_page: 1, total: data.length });

test.describe('Admin : collecte d\'offres', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'admin');
  });

  test('publier une annonce complète, rejeter une autre', async ({ page }) => {
    let liste = [annonce(1), annonce(2, { titre: 'Agent de terrain', organisme: 'ONG Exemple', signaux: ['frais de dossier'] })];
    let publiee: Record<string, unknown> | null = null;
    let rejetee = false;
    await simuler(page, {
      'GET /api/admin/sources-offres': { sources: [SOURCE] },
      'GET /api/admin/offres-importees': () => page1(liste),
      'POST /api/admin/offres-importees/1/publier': (route) => {
        publiee = route.request().postDataJSON();
        liste = liste.filter((a) => a.id !== 1);
        return { message: 'Offre publiée.', offre_id: 50 };
      },
      'POST /api/admin/offres-importees/2/rejeter': () => {
        rejetee = true;
        liste = [];
        return { message: 'Annonce rejetée. Elle ne sera pas réimportée.' };
      },
    });
    await page.goto('/admin/collecte');
    await expect(page.getByRole('link', { name: 'Collecte d\'offres' })).toBeVisible();
    await expect(page.locator('[data-test="onglet-a_valider"]')).toContainText('2');

    const cartes = page.locator('[data-test="annonce"]');
    await expect(cartes).toHaveCount(2);
    await expect(cartes.first()).toContainText('UNICEF');
    await expect(cartes.first().getByRole('link', { name: 'Voir l\'annonce d\'origine' })).toHaveAttribute('href', 'https://reliefweb.int/job/1/poste');
    await expect(cartes.nth(1).locator('[data-test="annonce-suspecte"]')).toContainText('frais de dossier');

    await cartes.first().locator('[data-test="publier"]').click();
    await expect.poll(() => publiee).toEqual({
      titre: 'Chargé de projet WASH', organisme: 'UNICEF', type: 'emploi', pays: 'Guinée', location: null,
      date_limite: '2027-01-15', resume: 'Coordonner les activités du projet.',
    });
    await expect(page.getByText('Offre publiée.')).toBeVisible();
    await expect(cartes).toHaveCount(1);

    await cartes.first().locator('[data-test="rejeter"]').click();
    await expect.poll(() => rejetee).toBe(true);
    await expect(page.getByText('Aucune annonce à valider pour le moment.')).toBeVisible();
  });

  test('une annonce incomplète passe par le formulaire', async ({ page }) => {
    let corps: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/admin/sources-offres': { sources: [SOURCE] },
      'GET /api/admin/offres-importees': page1([annonce(3, { organisme: null, pays: null, resume: null })]),
      'POST /api/admin/offres-importees/3/publier': (route) => {
        corps = route.request().postDataJSON();
        return { message: 'Offre publiée.', offre_id: 51 };
      },
    });
    await page.goto('/admin/collecte');
    const carte = page.locator('[data-test="annonce"]').first();
    await expect(carte).toContainText('Organisme à préciser');
    await carte.getByRole('button', { name: 'Compléter et publier' }).click();

    const formulaire = page.locator('[data-test="edition-annonce"]');
    await formulaire.locator('[data-test="publier-brouillon"]').click();
    await expect(formulaire.getByText('Indiquez l\'organisme qui recrute.')).toBeVisible();
    await expect(formulaire.getByText('Choisissez un pays de la liste.')).toBeVisible();
    expect(corps).toBeNull();

    await formulaire.getByLabel('Organisme').fill('  Plan International ');
    await formulaire.locator('[data-test="edition-pays"]').selectOption('Sierra Leone');
    await formulaire.getByLabel('Ville').fill('Freetown');
    await formulaire.getByLabel('Résumé').fill('Appui à la communication du programme.');
    await formulaire.locator('[data-test="publier-brouillon"]').click();
    await expect.poll(() => corps).toEqual({
      titre: 'Chargé de projet WASH', organisme: 'Plan International', type: 'emploi', pays: 'Sierra Leone', location: 'Freetown',
      date_limite: '2027-01-15', resume: 'Appui à la communication du programme.',
    });
  });

  test('ajouter une source proposée et la lire', async ({ page }) => {
    let sources: unknown[] = [];
    let creee: Record<string, unknown> | null = null;
    let lue = false;
    await simuler(page, {
      'GET /api/admin/sources-offres': () => ({ sources }),
      'GET /api/admin/offres-importees': page1([]),
      'GET /api/admin/collecte-ia': ETAT_IA,
      'POST /api/admin/sources-offres': (route) => {
        creee = route.request().postDataJSON();
        sources = [{ ...SOURCE, collectee_le: null, dernieres_nouvelles: 0, a_valider: 0 }];
        return { statut: 201, corps: { message: 'Source ajoutée.', source: sources[0] } };
      },
      'POST /api/admin/sources-offres/1/collecter': () => {
        lue = true;
        sources = [SOURCE];
        return { message: '2 nouvelle(s) annonce(s) à valider.', nouvelles: 2 };
      },
    });
    await page.goto('/admin/collecte');
    await page.locator('[data-test="onglet-sources"]').click();

    const proposees = page.locator('[data-test="sources-proposees"]');
    await expect(proposees).toContainText('ReliefWeb (ONU) - Sénégal');
    await proposees.getByRole('button', { name: 'Ajouter ReliefWeb (ONU) - Guinée' }).click();
    await expect(page.getByLabel('Adresse du flux RSS')).toHaveValue(SOURCE.url);
    await page.locator('[data-test="enregistrer-source"]').click();
    await expect.poll(() => creee).toEqual({ nom: SOURCE.nom, format: 'rss', url: SOURCE.url, type_offre: 'emploi', pays: 'Guinée', active: true, traduire: true, publier_auto: false });
    await expect(page.getByText('Source ajoutée.')).toBeVisible();
    await expect(page.locator('[data-test="source"]')).toContainText('Pas encore lue');
    // Déjà suivie : elle n'est plus proposée
    await expect(proposees).not.toContainText('ReliefWeb (ONU) - Guinée');

    await page.locator('[data-test="collecter"]').click();
    await expect.poll(() => lue).toBe(true);
    await expect(page.getByText('2 nouvelle(s) annonce(s) à valider.')).toBeVisible();
    await expect(page.locator('[data-test="onglet-a_valider"]')).toContainText('2');
  });

  test('un site d\'emploi est refusé et l\'erreur de lecture est affichée', async ({ page }) => {
    await simuler(page, {
      'GET /api/admin/sources-offres': { sources: [{ ...SOURCE, derniere_erreur: 'Le site a répondu 503.' }] },
      'GET /api/admin/offres-importees': page1([]),
      'GET /api/admin/collecte-ia': { ...ETAT_IA, cle_presente: false },
      'POST /api/admin/sources-offres': { statut: 422, corps: {
        message: 'Ce site ne permet pas de reprendre ses annonces. Ajoutez plutôt le site de l\'organisme lui-même.',
        errors: { url: ['Site non autorisé.'] } } },
    });
    await page.goto('/admin/collecte');
    await page.locator('[data-test="onglet-sources"]').click();
    await expect(page.locator('[data-test="erreur-source"]')).toContainText('Le site a répondu 503.');

    await page.locator('[data-test="nouvelle-source"]').click();
    await page.getByLabel('Nom', { exact: true }).fill('LinkedIn');
    await page.getByLabel('Adresse du flux RSS').fill('https://www.linkedin.com/jobs/rss');
    await page.locator('[data-test="enregistrer-source"]').click();
    await expect(page.locator('[data-test="formulaire-source"]').getByText('Site non autorisé.')).toBeVisible();
    // Sans clé : la lecture des pages web est en pause, les flux RSS continuent
    await expect(page.locator('[data-test="cle-absente"]')).toContainText('ANTHROPIC_API_KEY');
  });

  test('page web lue par l\'IA : ajout, lecture, réglages et dépenses', async ({ page }) => {
    const PAGE = { ...SOURCE, id: 2, nom: 'Agence ONU - emplois', url: 'https://www.exemple-onu.org/emplois', format: 'page',
      collectee_le: null, dernieres_nouvelles: 0, a_valider: 0 };
    let sources: unknown[] = [];
    let creee: Record<string, unknown> | null = null;
    let reglages: Record<string, unknown> | null = null;
    let etat = { ...ETAT_IA };
    await simuler(page, {
      'GET /api/admin/sources-offres': () => ({ sources }),
      'GET /api/admin/offres-importees': () => page1([annonce(9, { type: 'bourse', pays: 'France', couverture: ['scolarite', 'logement'] })]),
      'GET /api/admin/collecte-ia': () => etat,
      'POST /api/admin/sources-offres': (route) => {
        creee = route.request().postDataJSON();
        sources = [PAGE];
        return { statut: 201, corps: { message: 'Source ajoutée.', source: PAGE } };
      },
      'POST /api/admin/sources-offres/2/collecter': () => {
        etat = { ...etat, en_cours: 1 };
        return { message: 'Lecture lancée : les annonces arrivent dans quelques minutes.', nouvelles: 0 };
      },
      'PUT /api/admin/collecte-ia': (route) => {
        reglages = route.request().postDataJSON();
        etat = { ...etat, ...reglages };
        return { message: 'Réglages enregistrés.', ...etat };
      },
    });
    await page.goto('/admin/collecte');
    // Bourse lue par l'IA : ce qu'elle couvre est affiché
    await expect(page.locator('[data-test="annonce-couverture"]')).toContainText('Frais de scolarité, Logement');

    await page.locator('[data-test="onglet-sources"]').click();
    const carte = page.locator('[data-test="carte-ia"]');
    await expect(carte).toContainText('3 / 100');
    await expect(carte.locator('[data-test="cout-mois"]')).toHaveText('0,42 $ / 5,00 $');
    await expect(carte).toContainText('Claude Opus 5.6 : le plus précis');

    await page.locator('[data-test="nouvelle-source"]').click();
    await page.locator('[data-test="source-format"]').selectOption('page');
    await page.getByLabel('Nom', { exact: true }).fill(PAGE.nom);
    await page.getByLabel('Adresse de la page').fill(PAGE.url);
    await page.locator('[data-test="enregistrer-source"]').click();
    await expect.poll(() => creee).toEqual({ nom: PAGE.nom, format: 'page', url: PAGE.url, type_offre: 'emploi', pays: 'Guinée', active: true, traduire: true, publier_auto: false });
    await expect(page.locator('[data-test="format-source"]')).toHaveText('Page web');

    await page.locator('[data-test="collecter"]').click();
    await expect(page.getByText('Lecture lancée : les annonces arrivent dans quelques minutes.')).toBeVisible();
    await expect(carte).toContainText('1 lecture(s) en cours');

    await page.locator('[data-test="regler-ia"]').click();
    await page.getByLabel('Modèle de l\'IA').selectOption('claude-haiku-5-5');
    await page.getByLabel('Lectures par jour').fill('40');
    await page.getByLabel('Budget par mois ($)').fill('2');
    await page.locator('[data-test="enregistrer-ia"]').click();
    await expect.poll(() => reglages).toEqual({ modele: 'claude-haiku-5-5', limite_jour: 40, budget_mois: 2, resume_email: true });
    await expect(page.getByText('Réglages enregistrés.')).toBeVisible();
    await expect(carte).toContainText('Claude Haiku 5.5 : le moins cher');
    await expect(carte).toContainText('3 / 40');
  });

  test('annonces traduites par l\'IA et bourses proposées', async ({ page }) => {
    let sources: unknown[] = [{ ...SOURCE, traduire: true }];
    let creee: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/admin/sources-offres': () => ({ sources }),
      'GET /api/admin/offres-importees': page1([
        annonce(11, { titre: 'WASH Officer', traduction: 'a_faire' }),
        annonce(12, { titre: 'Chargé(e) WASH', traduction: 'faite' }),
        annonce(13, { titre: 'Driver', traduction: 'echec' }),
      ]),
      'GET /api/admin/collecte-ia': { ...ETAT_IA, cle_presente: false },
      'POST /api/admin/sources-offres': (route) => {
        creee = route.request().postDataJSON();
        sources = [...sources, { ...SOURCE, id: 3, nom: String(creee!['nom']), url: String(creee!['url']), format: 'page', type_offre: 'bourse', pays: 'Royaume-Uni' }];
        return { statut: 201, corps: { message: 'Source ajoutée.', source: sources[1] } };
      },
    });
    await page.goto('/admin/collecte');
    const badges = page.locator('[data-test="traduction"]');
    await expect(badges.nth(0)).toHaveText('À traduire : la clé de l\'IA n\'est pas configurée');
    await expect(badges.nth(1)).toHaveText('Traduite et résumée par l\'IA : vérifiez avant de publier');
    await expect(badges.nth(2)).toHaveText('Traduction impossible : corrigez l\'annonce avant de publier');

    await page.locator('[data-test="onglet-sources"]').click();
    await expect(page.locator('[data-test="source"]')).toContainText('traduites par l\'IA');
    const bourses = page.locator('[data-test="bourses-proposees"]');
    await expect(bourses.locator('li')).toHaveCount(7);
    await bourses.getByRole('button', { name: 'Ajouter Chevening (gouvernement britannique)' }).click();
    await expect(page.locator('[data-test="source-format"]')).toHaveValue('page');
    await expect(page.locator('[data-test="source-traduire"]')).toHaveCount(0); // une page est toujours lue par l'IA
    await page.locator('[data-test="enregistrer-source"]').click();
    await expect.poll(() => creee).toEqual({ nom: 'Chevening (gouvernement britannique)', format: 'page', url: 'https://www.chevening.org/scholarships/',
      type_offre: 'bourse', pays: 'Royaume-Uni', active: true, traduire: true, publier_auto: false });
    await expect(bourses.locator('li')).toHaveCount(6);

    // Une source RSS peut couper la traduction
    await page.locator('[data-test="nouvelle-source"]').click();
    await expect(page.locator('[data-test="source-traduire"]')).toBeChecked();
    await page.locator('[data-test="source-traduire"]').uncheck();
    await page.getByLabel('Nom', { exact: true }).fill('Flux en français');
    await page.getByLabel('Adresse du flux RSS').fill('https://www.exemple.org/flux.xml');
    await page.locator('[data-test="enregistrer-source"]').click();
    await expect.poll(() => creee?.['traduire']).toBe(false);
  });

  test('publication automatique, retrait, liens morts et statistiques', async ({ page }) => {
    const STATS = { lues: 30, publiees: 4, rejetees: 22, vues: 120, clics: 9, liens_morts: 1, cout_ia: 0.12, alerte_rejets: true };
    let publiees = [annonce(20, { statut: 'publiee', publiee_auto: true, decide_le: '2026-12-29T05:00:00Z', offre_id: 70 })];
    let retirees = [{ id: 71, titre: 'Agent de terrain', organisme: 'UNICEF', type: 'emploi', pays: 'Guinée', lien: 'https://reliefweb.int/job/71',
      raison: 'lien_mort', retiree_le: '2026-12-29T05:00:00Z', source: { id: 1, nom: SOURCE.nom } }];
    let retiree = false;
    let remise = false;
    let modifiee: Record<string, unknown> | null = null;
    let reglages: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/admin/sources-offres': { sources: [{ ...SOURCE, traduire: true, publier_auto: true, stats: STATS }] },
      'GET /api/admin/offres-importees': (route) => page1(new URL(route.request().url()).searchParams.get('statut') === 'publiee' ? publiees : []),
      'GET /api/admin/offres-collectees/retirees': () => page1(retirees),
      'GET /api/admin/collecte-ia': { ...ETAT_IA, resume_email: true },
      'POST /api/admin/offres-importees/20/retirer': () => { retiree = true; publiees = []; return { message: 'Offre retirée du site. L\'annonce ne sera pas réimportée.' }; },
      'POST /api/admin/offres-collectees/71/remettre': () => { remise = true; retirees = []; return { message: 'Offre remise en ligne.' }; },
      'PUT /api/admin/sources-offres/1': (route) => { modifiee = route.request().postDataJSON(); return { message: 'Source modifiée.', source: SOURCE }; },
      'PUT /api/admin/collecte-ia': (route) => { reglages = route.request().postDataJSON(); return { message: 'Réglages enregistrés.', ...ETAT_IA, ...reglages }; },
    });
    await page.goto('/admin/collecte');

    // Publiée sans validation : badge et retrait
    await page.locator('[data-test="onglet-publiee"]').click();
    await expect(page.locator('[data-test="publiee-auto"]')).toHaveText('Publiée automatiquement');
    await page.locator('[data-test="retirer"]').click();
    await expect.poll(() => retiree).toBe(true);
    await expect(page.getByText('Offre retirée du site. L\'annonce ne sera pas réimportée.')).toBeVisible();

    // Lien mort : remise en ligne
    await page.locator('[data-test="onglet-retirees"]').click();
    await expect(page.locator('[data-test="raison-retrait"]')).toHaveText('Lien mort');
    await page.locator('[data-test="remettre"]').click();
    await expect.poll(() => remise).toBe(true);
    await expect(page.getByText('Aucune offre retirée.', { exact: false })).toBeVisible();

    // Statistiques et alerte qualité
    await page.locator('[data-test="onglet-sources"]').click();
    const stats = page.locator('[data-test="stats-source"]');
    await expect(stats).toContainText('30 lues');
    await expect(stats).toContainText('9 clics « Postuler »');
    await expect(stats).toContainText('1 liens morts');
    await expect(page.locator('[data-test="alerte-rejets"]')).toContainText('85 %');
    await expect(page.locator('[data-test="source"]')).toContainText('publication automatique');

    // L'option se coupe dans le formulaire
    await page.getByRole('button', { name: 'Modifier', exact: true }).click();
    await expect(page.locator('[data-test="source-publier-auto"]')).toBeChecked();
    await page.locator('[data-test="source-publier-auto"]').uncheck();
    await page.locator('[data-test="enregistrer-source"]').click();
    await expect.poll(() => modifiee?.['publier_auto']).toBe(false);

    // Point du matin par email : se coupe dans les réglages
    await page.locator('[data-test="regler-ia"]').click();
    await page.locator('[data-test="resume-email"]').uncheck();
    await page.locator('[data-test="enregistrer-ia"]').click();
    await expect.poll(() => reglages?.['resume_email']).toBe(false);
  });
});

test('la page de l\'offre cite la source de l\'annonce', async ({ page }) => {
  await simuler(page, { 'GET /api/public/offres/104': { ...BOURSE, source_nom: 'ReliefWeb (ONU) - Guinée' } });
  await page.goto('/offres/104');
  await expect(page.locator('[data-test="source-annonce"]')).toContainText('Annonce reprise de ReliefWeb (ONU) - Guinée');
});
