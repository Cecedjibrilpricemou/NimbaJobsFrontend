import { expect, test } from '@playwright/test';
import { BOURSE, OFFRES, simuler } from './outils';

/** Point 13 — pages publiques partageables : offre, entreprise (avis), vérification d'attestation. */
test.describe('Pages publiques', () => {
  test('offre : détail et bouton Postuler', async ({ page }) => {
    await simuler(page, { 'GET /api/public/offres/101': OFFRES[0] });
    await page.goto('/offres/101');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Stage développeur Angular');
    await expect(page.getByText('Atelier Numérique Test').first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Postuler/ }).or(page.getByRole('button', { name: /Postuler/ })).first()).toBeVisible();
  });

  test('offre d\'organisme : on postule sur son site (lien externe)', async ({ page }) => {
    const offre = { ...OFFRES[1], id: 103, entreprise_id: null, entreprise: null, organisme: 'Fondation Exemple',
      entreprise_nom: 'Fondation Exemple', lien_candidature: 'https://www.exemple.org/carrieres/postuler' };
    await simuler(page, { 'GET /api/public/offres/103': offre });
    await page.goto('/offres/103');
    const bouton = page.getByRole('link', { name: 'Postuler sur le site de l\'organisme' });
    await expect(bouton).toHaveAttribute('href', 'https://www.exemple.org/carrieres/postuler');
    await expect(bouton).toHaveAttribute('target', '_blank');
    await expect(page.getByText('exemple.org', { exact: true })).toBeVisible();
    await expect(page.getByText('Fondation Exemple').first()).toBeVisible();
    await expect(page.getByRole('link', { name: /^Postuler$/ })).toHaveCount(0);
  });

  test('bourse : pays d\'études, date limite et ce que couvre la bourse', async ({ page }) => {
    await simuler(page, { 'GET /api/public/offres/104': BOURSE });
    await page.goto('/offres/104');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bourse de master en santé publique');
    await expect(page.getByText('Pays d\'études')).toBeVisible();
    await expect(page.getByText('Niveau d\'études requis')).toBeVisible();
    await expect(page.getByText(/Date limite : 15 févr\. 2027/)).toBeVisible();
    const couvre = page.locator('ul.couverture');
    await expect(couvre.getByText('Frais de scolarité')).toBeVisible();
    await expect(couvre.getByText('Logement')).toBeVisible();
    await expect(couvre.getByText('Assurance santé')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Postuler sur le site de l\'organisme' })).toHaveAttribute('href', 'https://exemple.org/bourses');
  });

  test('offre inexistante : message clair', async ({ page }) => {
    await simuler(page, { 'GET /api/public/offres/999': { statut: 404, corps: { message: 'Introuvable' } } });
    await page.goto('/offres/999');
    await expect(page.getByText('Cette offre n\'existe pas ou n\'est plus disponible.')).toBeVisible();
  });

  test('entreprise : avis vérifiés, moyenne et réponse', async ({ page }) => {
    await simuler(page, {
      'GET /api/public/entreprises/7': {
        entreprise: { id: 7, nom_entreprise: 'Atelier Numérique Test', secteur_activite: 'Informatique', localisation: 'Kaloum', pays: 'Guinée',
          description: 'Agence web.', logo: null, linkedin: null, facebook: null, instagram: null, created_at: '2025-01-10T08:00:00Z' },
        offres: OFFRES,
        avis: {
          nombre: 2, moyenne: 4.5,
          criteres: { encadrement: 'Encadrement', apprentissage: 'Apprentissage', ambiance: 'Ambiance de travail', engagements: 'Respect des engagements' },
          moyennes: { encadrement: 5, apprentissage: 4.5, ambiance: 4, engagements: 4 },
          liste: [
            { id: 1, note: 5, criteres: {}, commentaire: 'Très bon encadrement.', auteur: 'Stagiaire · 2026', poste: 'Stage développeur Angular',
              publie_le: '2026-11-20T08:00:00Z', reponse: 'Merci pour ce retour !', repondu_le: '2026-11-21T08:00:00Z' },
            { id: 2, note: 4, criteres: {}, commentaire: 'Bonne ambiance.', auteur: 'Salarié · 2026', poste: null, publie_le: '2026-11-22T08:00:00Z', reponse: null, repondu_le: null },
          ],
        },
      },
    });
    await page.goto('/entreprises/7');
    const avis = page.locator('section', { has: page.locator('#titre-avis') });
    await expect(avis).toContainText('4,5');
    await expect(avis).toContainText('2 avis vérifiés');
    await expect(avis).toContainText('Stagiaire · 2026');
    await expect(avis).toContainText('Merci pour ce retour !');
    await expect(page.getByText('Kaloum, Guinée')).toBeVisible();
  });

  test('vérification d\'une attestation : code inconnu', async ({ page }) => {
    await simuler(page, { 'GET /api/public/attestations/ABCD-EFGH-JKLM': { statut: 404, corps: { message: 'Introuvable' } } });
    await page.goto('/verifier/ABCD-EFGH-JKLM');
    await expect(page.getByText('Aucun document ne correspond à ce code')).toBeVisible();
  });
});
