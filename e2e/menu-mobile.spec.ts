import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Menus sur téléphone : la page reste immobile derrière, Échap ou le fond sombre les ferment. */
test.describe('Menu mobile', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('accueil : le menu bloque la page et se ferme avec Échap', async ({ page }) => {
    await simuler(page);
    await page.goto('/');
    const bouton = page.locator('.btn-burger');
    await bouton.click();
    await expect(bouton).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#menu-mobile').getByRole('link', { name: 'Créer un compte candidat' })).toBeVisible();
    await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');

    await page.keyboard.press('Escape');
    await expect(bouton).toHaveAttribute('aria-expanded', 'false');
    await expect(bouton).toBeFocused();
    await expect(page.locator('body')).not.toHaveClass(/nj-menu-ouvert/);
  });

  test('page publique : les liens passent dans le menu', async ({ page }) => {
    await simuler(page);
    await page.goto('/offres/101');
    const entete = page.locator('app-entete-publique');
    await expect(entete.locator('nav.liens')).toBeHidden();
    await entete.getByRole('button', { name: 'Menu' }).click();
    await expect(entete.locator('#menu-public').getByRole('link', { name: 'Se connecter' })).toBeVisible();
    await expect(entete.getByRole('button', { name: 'Fermer le menu' })).toBeVisible();

    // Un appui sur le fond sombre ferme le menu
    await page.locator('.voile-menu').click({ position: { x: 180, y: 600 } });
    await expect(entete.locator('#menu-public')).toHaveCount(0);
    await expect(page.locator('body')).not.toHaveClass(/nj-menu-ouvert/);
  });

  test('espace candidat : la barre du haut reste visible et le menu se ferme après un lien', async ({ page }) => {
    await connecter(page, 'etudiant');
    await simuler(page);
    await page.goto('/dashboardetudiant');
    const bouton = page.locator('.btn-menu');
    const menu = page.locator('#menu-espace');
    await expect(menu).toBeHidden();

    await bouton.click();
    await expect(menu).toBeVisible();
    await expect(bouton).toBeVisible();
    await expect(bouton).toHaveAttribute('aria-label', 'Fermer le menu');
    await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');

    await menu.getByRole('link', { name: 'Mon profil' }).click();
    await expect(menu).toBeHidden();
    await expect(page.locator('body')).not.toHaveClass(/nj-menu-ouvert/);
  });
});
