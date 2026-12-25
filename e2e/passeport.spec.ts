import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 7.2 : passeport de compétences public, QR, PDF A5, nouveau lien. */
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect width="200" height="200" fill="#fff"/></svg>';
const APERCU = {
  nom: 'Mamadou B.', mis_a_jour_le: '2026-12-25', metier: 'Électricien', annees_experience: 7, presentation: 'Installations et dépannages.',
  competences: ['Câblage', 'Dépannage'],
  experiences: [{ source: 'stage', type: 'emploi', titre: 'Électricien de chantier', structure: 'Batiguinée', debut: '2025-01-01', fin: '2026-06-30',
    competences: ['Sécurité'], recommande: true, code_attestation: 'ABCD-2345-EFGH' }],
};
const BLOCS = { metier: 'Métier et présentation', experiences: 'Expériences vérifiées', competences: 'Compétences', langues: 'Langues',
  disponibilite: 'Disponibilité', ville: 'Ville' };
const etat = (champs: Record<string, unknown> = {}, code = 'ABCDEFGH23') => ({
  passeport: { actif: false, code, url: `https://nimbajobs.test/passeport/${code}`, blocs: ['metier', 'experiences', 'competences'],
    nom_complet: false, telephone: false, ...champs },
  blocs_disponibles: BLOCS, apercu: APERCU, qr_svg: SVG,
});

test('Candidat : activer, choisir les blocs, changer le lien, PDF', async ({ page }) => {
  await connecter(page, 'etudiant');
  const appels: string[] = [];
  let actif = false;
  let code = 'ABCDEFGH23';
  await simuler(page, {
    'GET /api/passeport': () => etat({ actif }, code),
    'PUT /api/passeport': (route) => {
      const corps = route.request().postDataJSON();
      appels.push('PUT ' + JSON.stringify(corps));
      if ('actif' in corps) actif = corps.actif;
      return { message: 'Passeport enregistré : la page publique est en ligne.', ...etat({ actif, ...corps }, code) };
    },
    'POST /api/passeport/nouveau-lien': () => {
      appels.push('POST nouveau-lien');
      code = 'ZZZZZZZZ22';
      return { message: 'Nouveau lien créé.', ...etat({ actif }, code) };
    },
    'GET /api/passeport/pdf': () => { appels.push('GET pdf'); return { corps: '%PDF-1.4', type: 'application/pdf' }; },
  });
  await page.goto('/dashboardetudiant/passeport');

  await expect(page.getByRole('heading', { name: 'Mon passeport de compétences' })).toBeVisible();
  // Désactivé par défaut : pas de lien ni de QR
  await expect(page.getByRole('switch', { name: 'Rendre mon passeport public' })).not.toBeChecked();
  await expect(page.getByLabel('Lien de votre passeport')).toHaveCount(0);
  // Aperçu
  await expect(page.locator('app-fiche-passeport')).toContainText('Mamadou B.');
  await expect(page.locator('app-fiche-passeport')).toContainText('Vérifié par NimbaJobs');
  await expect(page.getByText('Jamais affichés : votre âge, votre genre, votre email ni votre adresse.')).toBeVisible();

  await page.getByRole('switch', { name: 'Rendre mon passeport public' }).check();
  await expect(page.getByLabel('Lien de votre passeport')).toHaveValue('https://nimbajobs.test/passeport/ABCDEFGH23');
  await expect(page.getByRole('img', { name: 'QR code de votre passeport' })).toBeVisible();

  const enregistrer = page.getByRole('button', { name: 'Enregistrer les réglages' });
  await expect(enregistrer).toBeDisabled();
  await page.getByLabel('Compétences', { exact: true }).uncheck();
  await page.getByLabel('Langues').check();
  await page.getByLabel('Nom complet').check();
  await page.getByLabel('Afficher mon numéro de téléphone').check();
  await enregistrer.click();
  await expect(enregistrer).toBeDisabled();

  await page.getByRole('button', { name: 'Télécharger le PDF A5' }).click();
  await expect.poll(() => appels.includes('GET pdf')).toBe(true);

  await page.getByRole('button', { name: 'Changer le lien' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Changer le lien' }).click();
  await expect(page.getByLabel('Lien de votre passeport')).toHaveValue('https://nimbajobs.test/passeport/ZZZZZZZZ22');

  expect(appels).toEqual([
    'PUT {"actif":true}',
    'PUT {"blocs":["metier","experiences","langues"],"nom_complet":true,"telephone":true}',
    'GET pdf',
    'POST nouveau-lien',
  ]);
});

test('Page publique : expériences vérifiées, jamais indexée', async ({ page }) => {
  await simuler(page, {
    'GET /api/public/passeport/ABCDEFGH23': { passeport: { ...APERCU, ville: 'Conakry', telephone: '+224 620 00 00 02',
      langues: [{ langue: 'Soussou', niveau: 'Langue maternelle' }] } },
  });
  await page.goto('/passeport/ABCDEFGH23');
  const fiche = page.locator('app-fiche-passeport');
  await expect(fiche.getByRole('heading', { name: 'Mamadou B.' })).toBeVisible();
  await expect(fiche).toContainText('Électricien, 7 ans d’expérience');
  await expect(fiche).toContainText('Électricien de chantier');
  await expect(fiche).toContainText('Recommandé');
  await expect(fiche.getByRole('link', { name: '+224 620 00 00 02' })).toHaveAttribute('href', 'tel:+224620000002');
  await expect(fiche.getByRole('link', { name: 'Vérifier l’attestation' })).toHaveAttribute('href', '/verifier/ABCD-2345-EFGH');
  await expect(fiche).toContainText('Compétences déclarées');
  await expect(fiche).toContainText('Soussou');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow');
});

test('Page publique : passeport désactivé ou lien changé', async ({ page }) => {
  await simuler(page, {});
  await page.goto('/passeport/ZZZZZZZZ99');
  await expect(page.getByRole('heading', { name: 'Ce passeport n’est pas disponible' })).toBeVisible();
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow');
});
