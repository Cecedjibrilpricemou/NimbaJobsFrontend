import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot A2 : annuler une acceptation (motif obligatoire) et bloquer / débloquer une entreprise. */
const candidature = (id: number, champs: Record<string, unknown> = {}) => ({
  id, offre_id: '101', user_id: String(id), status: 'acceptee', lettre_motivation: 'Je suis motivée par ce poste.', cv: 'cv.pdf', cv_est_fichier: true,
  date_entretien: '2026-12-19T10:00:00Z', lieu_entretien: 'Kaloum',
  created_at: '2026-12-18T08:00:00Z', updated_at: '2026-12-20T08:00:00Z', offre: { id: 101, titre: 'Assistant comptable' },
  user: { id, email: `candidat${id}@exemple.test`, profile: { prenom: `Awa${id}`, nom: 'Camara', type_profil: 'diplome' } },
  ...champs,
});

const MOTIF = 'Le poste a été supprimé suite à une réorganisation.';

test.describe('Entreprise : annuler une acceptation', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'entreprise');
  });

  test('motif obligatoire, puis la candidature passe en « Acceptation annulée »', async ({ page }) => {
    let corps: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/candidature': [candidature(1, { stage: { id: 9, statut: 'en_cours' } })],
      'POST /api/candidature/1/annuler-acceptation': (route) => {
        corps = route.request().postDataJSON();
        return { message: 'Acceptation annulée. Le candidat en est informé par email. Le dossier de stage est clos.',
          candidature: candidature(1, { status: 'annulee', annulee_le: '2026-12-21T09:00:00Z', motif_annulation: MOTIF }) };
      },
    });
    await page.goto('/entreprisedashboard/listecandidature');
    // Une acceptation ne se « refuse » plus : on l'annule
    await expect(page.getByRole('button', { name: 'Refuser la candidature' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Annuler l\'acceptation' }).first().click();

    const valider = page.locator('.decision').getByRole('button', { name: 'Annuler l\'acceptation' });
    await expect(valider).toBeDisabled();
    await page.locator('#message-candidat').fill('Court');
    await expect(valider).toBeDisabled();
    await page.locator('#message-candidat').fill(MOTIF);
    await valider.click();

    await expect.poll(() => corps).toEqual({ motif: MOTIF });
    await expect(page.locator('.dossier .encart.annulee')).toContainText(MOTIF);
    await expect(page.locator('.dossier-entete')).toContainText('Acceptation annulée');
    await expect(page.locator('.dossier-pied').getByRole('button', { name: /Accepter|Refuser|Annuler l'acceptation/ })).toHaveCount(0);
  });

  test('une entreprise bloquée pendant sa session est déconnectée avec le motif', async ({ page }) => {
    await simuler(page, {
      'GET /api/candidature': { statut: 403, corps: { message: 'Votre compte entreprise est bloqué. Motif : offres trompeuses.', statut_entreprise: 'bloque' } },
    });
    await page.goto('/entreprisedashboard/listecandidature');
    await expect(page.getByText('Votre compte entreprise est bloqué. Motif : offres trompeuses.')).toBeVisible();
    await expect(page).toHaveURL(/\/pro\/connexion/);
    expect(await page.evaluate(() => localStorage.getItem('token_key'))).toBeNull();
  });
});

test('candidat : l\'acceptation annulée et son motif sont affichés', async ({ page }) => {
  await connecter(page, 'etudiant');
  await simuler(page, {
    'GET /api/candidature': [candidature(2, { status: 'annulee', annulee_le: '2026-12-21T09:00:00Z', motif_annulation: MOTIF,
      offre: { id: 101, titre: 'Assistant comptable', entreprise: { nom_entreprise: 'Atelier test' } } })],
  });
  await page.goto('/dashboardetudiant/candidature');
  await expect(page.getByText('Acceptation annulée').first()).toBeVisible();
  await expect(page.getByText('L\'entreprise a annulé son acceptation le', { exact: false })).toBeVisible();
  await expect(page.getByText(MOTIF)).toBeVisible();
});

test.describe('Admin : bloquer puis débloquer une entreprise', () => {
  const compte = (statut: string) => ({
    id: '7', email: 'rh@atelier.test', created_at: '2026-12-01T08:00:00Z',
    entreprise: { nom_entreprise: 'Atelier test', secteur_activite: 'Informatique', localisation: 'Kaloum', contact: '+224 620 00 00 00', statut },
  });

  test('bloquer demande un motif, débloquer rend le compte', async ({ page }) => {
    await connecter(page, 'admin');
    let corpsBlocage: Record<string, unknown> | null = null;
    let debloquee = false;
    await simuler(page, {
      'GET /api/entrepriseliste': { liste_des_entreprises: [compte('valider')] },
      'PUT /api/admin/entreprises/7/bloquer': (route) => {
        corpsBlocage = route.request().postDataJSON();
        return { message: 'Entreprise bloquée. Elle en a été informée par email.', email_envoye: true };
      },
      'PUT /api/admin/entreprises/7/debloquer': () => {
        debloquee = true;
        return { message: 'Entreprise débloquée. Elle en a été informée par email.', email_envoye: true };
      },
    });
    await page.goto('/admin/listeentreprise');
    await expect(page.getByRole('button', { name: 'Refuser l\'entreprise' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Bloquer l\'entreprise' }).click();

    const fenetre = page.getByRole('alertdialog');
    await fenetre.getByRole('button', { name: 'Bloquer' }).click();
    await expect(fenetre.getByText('Indiquez le motif du blocage : il sera envoyé à l\'entreprise.')).toBeVisible();
    expect(corpsBlocage).toBeNull();
    await page.locator('#motif-blocage').fill('Plusieurs candidats signalent des frais demandés.');
    await fenetre.getByRole('button', { name: 'Bloquer' }).click();
    await expect.poll(() => corpsBlocage).toEqual({ motif: 'Plusieurs candidats signalent des frais demandés.' });
    await expect(page.locator('tbody')).toContainText('Bloquée');

    await page.getByRole('button', { name: 'Débloquer l\'entreprise' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Débloquer' }).click();
    await expect.poll(() => debloquee).toBe(true);
    await expect(page.locator('tbody')).toContainText('Validée');
    await expect(page.getByRole('button', { name: 'Bloquer l\'entreprise' })).toBeVisible();
  });
});
