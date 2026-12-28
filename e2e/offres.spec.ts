import { expect, Route, test } from '@playwright/test';
import { BOURSE, OFFRES, simuler } from './outils';

type Offre = (typeof OFFRES)[number] | typeof BOURSE;

/** API simulée de /api/offresafficher : mêmes filtres et même pagination que l'API */
function listeSimulee(offres: Offre[], requetes: URLSearchParams[] = []) {
  return (route: Route) => {
    const p = new URL(route.request().url()).searchParams;
    requetes.push(p);
    const q = (p.get('q') ?? '').toLowerCase();
    const filtrees = offres
      .filter((o) => !p.get('type') || o.type === p.get('type'))
      .filter((o) => !p.get('pays') || o.pays === p.get('pays'))
      .filter((o) => !p.get('ville') || (o.location ?? '').toLowerCase().includes(p.get('ville')!.toLowerCase()))
      .filter((o) => !q || `${o.titre} ${o.description}`.toLowerCase().includes(q));
    const parPage = Number(p.get('par_page') ?? 4);
    const page = Number(p.get('page') ?? 1);
    return {
      data: filtrees.slice((page - 1) * parPage, page * parPage),
      current_page: page, per_page: parPage, total: filtrees.length, last_page: Math.max(1, Math.ceil(filtrees.length / parPage)),
      filtres_disponibles: {
        pays: [...new Set(offres.map((o) => o.pays))].sort(),
        villes: [...new Set(offres.map((o) => o.location))].sort(),
      },
    };
  };
}

const TOUTES = [...OFFRES, BOURSE];

/** Page publique /offres : filtres dans l'adresse, pagination, état vide. */
test.describe('Page publique des offres', () => {
  test('liste les offres et mène à la page d\'une offre', async ({ page }) => {
    const requetes: URLSearchParams[] = [];
    const inconnus = await simuler(page, { 'GET /api/offresafficher': listeSimulee(TOUTES, requetes) });
    await page.goto('/offres');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText("Offres de stage et d'emploi");
    await expect(page.getByText('3 offres')).toBeVisible();
    await expect(page.locator('app-carte-offre')).toHaveCount(3);
    await expect(page).toHaveTitle(/Offres de stage et d'emploi/);
    expect(requetes[0].get('par_page')).toBe('12');

    await page.getByRole('link', { name: 'Stage développeur Angular' }).click();
    await expect(page).toHaveURL(/\/offres\/101$/);
    expect(inconnus.filter((c) => !c.includes('/public/offres/')), `Appels API non simulés : ${inconnus.join(', ')}`).toEqual([]);
  });

  test('les filtres sont dans l\'adresse et changent le titre', async ({ page }) => {
    const requetes: URLSearchParams[] = [];
    await simuler(page, { 'GET /api/offresafficher': listeSimulee(TOUTES, requetes) });
    await page.goto('/offres');

    // Type : un vrai lien
    await page.getByRole('navigation', { name: "Type d'offre" }).getByRole('link', { name: 'Emploi' }).click();
    await expect(page).toHaveURL(/\/offres\?type=emploi$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Emplois');
    await expect(page.locator('app-carte-offre')).toHaveCount(1);
    await expect(page.getByText('Comptable junior')).toBeVisible();

    // Ville : le type reste choisi
    await page.locator('#offres-ville').selectOption('Dakar');
    await expect(page).toHaveURL(/type=emploi/);
    await expect(page).toHaveURL(/ville=Dakar/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Emplois à Dakar');

    // Effacer : retour à toutes les offres
    await page.getByRole('link', { name: 'Effacer les filtres' }).click();
    await expect(page).toHaveURL(/\/offres$/);
    await expect(page.locator('app-carte-offre')).toHaveCount(3);

    // Mot-clé : envoyé avec le bouton
    await page.locator('#offres-recherche').fill('master');
    await page.getByRole('button', { name: 'Rechercher' }).click();
    await expect(page).toHaveURL(/\?q=master$/);
    await expect(page.locator('app-carte-offre')).toHaveCount(1);
    await expect(page.getByText('Bourse de master en santé publique')).toBeVisible();
    expect(requetes.at(-1)?.get('q')).toBe('master');
  });

  test('une adresse partagée rouvre la même recherche', async ({ page }) => {
    const requetes: URLSearchParams[] = [];
    await simuler(page, { 'GET /api/offresafficher': listeSimulee(TOUTES, requetes) });
    await page.goto('/offres?type=stage&pays=Guin%C3%A9e&mode=lune');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Stages : Guinée');
    await expect(page.locator('#offres-pays')).toHaveValue('Guinée');
    await expect(page.getByRole('link', { name: 'Stage', exact: true })).toHaveAttribute('aria-current', 'page');
    // Une valeur inconnue n'est pas envoyée à l'API
    expect(requetes[0].get('type')).toBe('stage');
    expect(requetes[0].has('mode')).toBe(false);
  });

  test('pagination : 12 offres par page, de vrais liens', async ({ page }) => {
    const beaucoup = Array.from({ length: 30 }, (_, i) => ({ ...OFFRES[0], id: 1000 + i, titre: `Offre numéro ${i + 1}` }));
    await simuler(page, { 'GET /api/offresafficher': listeSimulee(beaucoup) });
    await page.goto('/offres');

    await expect(page.locator('app-carte-offre')).toHaveCount(12);
    const pages = page.getByRole('navigation', { name: 'Pages de résultats' });
    await expect(pages.locator('[aria-current="page"]')).toHaveText('1');
    await expect(pages.getByRole('link', { name: 'Page 2' })).toHaveAttribute('href', '/offres?page=2');

    await pages.getByRole('link', { name: 'Suivante' }).click();
    await expect(page).toHaveURL(/\/offres\?page=2$/);
    await expect(page.getByText('Offre numéro 13', { exact: true })).toBeVisible();
    await expect(pages.locator('[aria-current="page"]')).toHaveText('2');

    await page.goto('/offres?page=3');
    await expect(page.locator('app-carte-offre')).toHaveCount(6);
    await expect(pages.getByRole('link', { name: 'Suivante' })).toHaveCount(0);
    await expect(pages.getByRole('link', { name: 'Précédente' })).toHaveAttribute('href', '/offres?page=2');
  });

  test('aucun résultat : effacer les filtres ou recevoir les offres par email', async ({ page }) => {
    await simuler(page, { 'GET /api/offresafficher': listeSimulee(TOUTES) });
    await page.goto('/offres?q=astronaute');

    await expect(page.getByText('Aucune offre ne correspond à votre recherche.')).toBeVisible();
    await expect(page.locator('.etat-vide').getByRole('link', { name: 'Recevoir les nouvelles offres par email' })).toHaveAttribute('href', '/InscriptionEtudiant');
    await page.locator('.etat-vide').getByRole('link', { name: 'Effacer les filtres' }).click();
    await expect(page.locator('app-carte-offre')).toHaveCount(3);
  });

  test('erreur de chargement puis « Réessayer »', async ({ page }) => {
    let appels = 0;
    const liste = listeSimulee(TOUTES);
    await simuler(page, { 'GET /api/offresafficher': (route: Route) => (++appels === 1 ? { statut: 500, corps: {} } : liste(route)) });
    await page.goto('/offres');

    await page.getByRole('button', { name: 'Réessayer' }).click();
    await expect(page.locator('app-carte-offre')).toHaveCount(3);
  });

  test('l\'accueil mène à toutes les offres', async ({ page }) => {
    await simuler(page, { 'GET /api/offresafficher': listeSimulee(TOUTES) });
    await page.goto('/');
    await page.getByRole('link', { name: 'Voir toutes les offres' }).click();
    await expect(page).toHaveURL(/\/offres$/);
    await expect(page.locator('app-carte-offre')).toHaveCount(3);
  });
});
