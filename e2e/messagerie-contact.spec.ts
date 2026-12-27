import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

const MESSAGE = {
  id: 7, user_id: null, nom: 'Awa Camara', email: 'awa@exemple.test', profil: 'candidat', sujet: 'Mon CV ne passe pas',
  message: "Bonjour,\nje n'arrive pas à envoyer mon CV.", statut: 'nouveau', lu_le: null, reponses_count: 0,
  derniere_activite_le: '2026-12-27T10:00:00Z', created_at: '2026-12-27T10:00:00Z', updated_at: '2026-12-27T10:00:00Z',
};
const COMPTEURS = { nouveau: 1, lu: 0, repondu: 0, archive: 2 };

/** Messagerie de contact : « Écrivez-nous » sur l'accueil, boîte de l'admin, conversation par lien. */
test.describe('Messagerie de contact', () => {
  test('un visiteur écrit depuis l\'accueil en choisissant son profil', async ({ page }) => {
    let corps: Record<string, unknown> | null = null;
    await simuler(page, {
      'POST /api/envoyer-message': (route) => { corps = route.request().postDataJSON(); return { statut: 201, corps: { success: true, message: 'ok' } }; },
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Nous écrire' }).click();
    const section = page.locator('#contact');
    await expect(section.getByRole('heading', { name: 'Écrivez-nous' })).toBeVisible();

    for (const profil of ['Candidat', 'Entreprise', 'Cabinet', 'École', 'Autre']) {
      await expect(section.getByText(profil, { exact: true })).toBeVisible();
    }
    await section.getByText('École', { exact: true }).click();
    await section.getByLabel('Nom').fill('Lycée de Kipé');
    await section.getByLabel('Email').fill('direction@lycee.test');
    await section.getByLabel('Sujet').fill('Partenariat');
    await section.getByLabel('Message').fill('Nous voulons inscrire nos élèves de terminale.');
    await section.getByRole('button', { name: 'Envoyer le message' }).click();

    await expect(page.getByText(/Un email de confirmation vient de partir/)).toBeVisible();
    expect(corps).toMatchObject({ profil: 'ecole', nom: 'Lycée de Kipé', sujet: 'Partenariat', site_web: '' });
  });

  test('l\'admin voit les non-lus, ouvre la conversation et répond', async ({ page }) => {
    await connecter(page, 'admin');
    let reponse: unknown = null;
    await simuler(page, {
      'GET /api/messages/non-lus': { non_lus: 1 },
      'GET /api/messages': { data: [MESSAGE], current_page: 1, last_page: 1, total: 1, compteurs: COMPTEURS },
      'GET /api/messages/7': { data: { ...MESSAGE, statut: 'lu', reponses: [], lien_actif: false } },
      'POST /api/messages/7/reponses': (route) => {
        reponse = route.request().postDataJSON();
        return { statut: 201, corps: { message: 'Réponse envoyée par email.', email_envoye: true, data: {
          ...MESSAGE, statut: 'repondu', lien_actif: true,
          reponses: [{ id: 1, auteur: 'equipe', contenu: 'Votre CV doit faire moins de 2 Mo.', created_at: '2026-12-27T11:00:00Z', par: 'admin@exemple.test' }],
        } } };
      },
    });
    await page.goto('/admin/message');
    await expect(page.locator('.compteur-menu').first()).toHaveText(/1/);
    await page.getByRole('button', { name: /Awa Camara/ }).click();

    const dialogue = page.getByRole('dialog');
    await expect(dialogue.getByText("je n'arrive pas à envoyer mon CV.")).toBeVisible();
    await dialogue.getByLabel('Votre réponse').fill('Votre CV doit faire moins de 2 Mo.');
    await dialogue.getByRole('button', { name: 'Envoyer la réponse' }).click();

    await expect(page.getByText('Réponse envoyée par email.')).toBeVisible();
    await expect(dialogue.locator('.bulle.equipe')).toContainText('moins de 2 Mo');
    expect(reponse).toEqual({ contenu: 'Votre CV doit faire moins de 2 Mo.' });
  });

  test('la personne répond par le lien reçu, et un lien expiré le dit clairement', async ({ page }) => {
    const jeton = 'a'.repeat(40);
    await simuler(page, {
      [`GET /api/public/messages/${jeton}`]: {
        nom: 'Awa Camara', sujet: 'Mon CV ne passe pas', message: 'Bonjour', created_at: '2026-12-27T10:00:00Z', expire_le: '2027-01-26T10:00:00Z',
        reponses: [{ auteur: 'equipe', contenu: 'Votre CV doit faire moins de 2 Mo.', created_at: '2026-12-27T11:00:00Z' }],
      },
      [`POST /api/public/messages/${jeton}`]: {
        statut: 201, corps: { message: 'Réponse envoyée.', nom: 'Awa Camara', sujet: 'Mon CV ne passe pas', message: 'Bonjour',
          created_at: '2026-12-27T10:00:00Z', expire_le: '2027-01-26T10:00:00Z',
          reponses: [{ auteur: 'equipe', contenu: 'Votre CV doit faire moins de 2 Mo.', created_at: '2026-12-27T11:00:00Z' },
                     { auteur: 'visiteur', contenu: 'Merci, ça marche !', created_at: '2026-12-27T12:00:00Z' }] },
      },
      [`GET /api/public/messages/${'b'.repeat(40)}`]: { statut: 404, corps: { message: 'Lien plus valable' } },
    });

    await page.goto(`/contact/${jeton}`);
    await expect(page.getByRole('heading', { name: 'Mon CV ne passe pas' })).toBeVisible();
    await expect(page.getByText('Votre CV doit faire moins de 2 Mo.')).toBeVisible();
    await page.getByLabel('Votre réponse').fill('Merci, ça marche !');
    await page.getByRole('button', { name: 'Envoyer ma réponse' }).click();
    await expect(page.getByText('Réponse envoyée. Nous vous répondrons par email.')).toBeVisible();
    await expect(page.getByText('Merci, ça marche !')).toBeVisible();

    await page.goto(`/contact/${'b'.repeat(40)}`);
    await expect(page.getByRole('heading', { name: 'Lien plus valable' })).toBeVisible();
  });
});
