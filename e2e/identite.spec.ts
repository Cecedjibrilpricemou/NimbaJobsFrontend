import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot A3.1 : vérification de la pièce d'identité avant de publier des petits boulots. */
const TYPES = { cni: 'Carte d\'identité', passeport: 'Passeport', carte_consulaire: 'Carte consulaire', permis: 'Permis de conduire' };
const PDF = { name: 'piece.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%test\n') };
const MOTIF = 'La photo est floue, le nom est illisible.';

test.describe('Candidat : Mes petits boulots', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'etudiant');
  });

  test('première fois : champs obligatoires, puis envoi et attente de vérification', async ({ page }) => {
    let corps = '';
    await simuler(page, {
      'GET /api/identite': { verification: null, telephone_requis: true, types: TYPES },
      'POST /api/identite': (route) => {
        corps = route.request().postDataBuffer()?.toString('latin1') ?? '';
        return { statut: 201, corps: {
          message: 'Pièce envoyée. Notre équipe la vérifie et vous prévient par email.',
          verification: { statut: 'en_attente', type_piece: 'cni', motif: null, soumis_le: '2026-12-22T09:00:00Z', decide_le: null },
        } };
      },
    });
    await page.goto('/dashboardetudiant/petits-boulots');
    await expect(page.getByRole('link', { name: 'Mes petits boulots' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Faites vérifier votre identité' })).toBeVisible();

    await page.getByRole('button', { name: 'Envoyer pour vérification' }).click();
    await expect(page.getByText('Choisissez le type de pièce.')).toBeVisible();
    await expect(page.getByText('Ajoutez la photo ou le scan du recto de votre pièce.')).toBeVisible();
    await expect(page.getByText('Numéro de téléphone invalide')).toBeVisible();
    expect(corps).toBe('');

    await page.getByLabel('Type de pièce').selectOption('cni');
    await page.locator('#identite-recto').setInputFiles(PDF);
    await expect(page.locator('.piece-pb.prete')).toContainText('piece.pdf');
    await page.getByLabel('Numéro de téléphone').fill('+224 620 00 00 00');
    await page.getByRole('button', { name: 'Envoyer pour vérification' }).click();

    await expect(page.locator('.etat-identite')).toContainText('En cours de vérification');
    await expect(page.getByRole('button', { name: 'Envoyer pour vérification' })).toHaveCount(0);
    expect(corps).toContain('name="type_piece"');
    expect(corps).toContain('cni');
    expect(corps).toContain('name="recto"; filename="piece.pdf"');
    expect(corps).not.toContain('name="verso"');
    expect(corps).toContain('+224 620 00 00 00');
  });

  test('après un refus : le motif est affiché et une nouvelle pièce peut être envoyée', async ({ page }) => {
    await simuler(page, {
      'GET /api/identite': {
        verification: { statut: 'refusee', type_piece: 'passeport', motif: MOTIF, soumis_le: '2026-12-20T09:00:00Z', decide_le: '2026-12-21T09:00:00Z' },
        telephone_requis: false, types: TYPES,
      },
    });
    await page.goto('/dashboardetudiant/petits-boulots');
    await expect(page.locator('.etat-identite')).toContainText('Pièce refusée');
    await expect(page.locator('.etat-identite .encart.annulee')).toContainText(MOTIF);
    await expect(page.getByRole('button', { name: 'Envoyer pour vérification' })).toBeVisible();
    // Le téléphone est déjà dans le profil : il n'est pas redemandé
    await expect(page.getByLabel('Numéro de téléphone')).toHaveCount(0);
  });

  test('identité vérifiée : plus de formulaire', async ({ page }) => {
    await simuler(page, {
      'GET /api/identite': {
        verification: { statut: 'verifiee', type_piece: 'cni', motif: null, soumis_le: '2026-12-20T09:00:00Z', decide_le: '2026-12-21T09:00:00Z' },
        telephone_requis: false, types: TYPES,
      },
    });
    await page.goto('/dashboardetudiant/petits-boulots');
    await expect(page.locator('.etat-identite')).toContainText('Identité vérifiée');
    await expect(page.getByRole('button', { name: 'Envoyer pour vérification' })).toHaveCount(0);
  });
});

test.describe('Admin : onglet Identités', () => {
  const piece = (id: number) => ({
    id, statut: 'en_attente', type_piece: 'cni', type_libelle: 'Carte d\'identité', a_recto: true, a_verso: false,
    motif: null, soumis_le: '2026-12-22T09:00:00Z', decide_le: null,
    personne: { email: `personne${id}@exemple.test`, prenom: 'Mariama', nom: 'Diallo', telephone: '+224 620 00 00 00', ville: 'Conakry', pays: 'Guinée' },
  });

  test.beforeEach(async ({ page }) => {
    await connecter(page, 'admin');
  });

  test('ouvrir la pièce puis valider', async ({ page }) => {
    let liste = [piece(5)];
    let pieceOuverte = false;
    let validee = false;
    await simuler(page, {
      'GET /api/admin/identites': () => ({ identites: liste }),
      'GET /api/admin/identites/5/recto': () => { pieceOuverte = true; return {}; },
      'PUT /api/admin/identites/5/valider': () => {
        validee = true;
        liste = [];
        return { message: 'Identité validée. La personne en est informée par email.' };
      },
    });
    await page.goto('/admin/identites');
    await expect(page.getByRole('link', { name: 'Identités' })).toBeVisible();
    const carte = page.locator('.identite').first();
    await expect(carte).toContainText('Mariama Diallo');
    await expect(carte).toContainText('Conakry, Guinée');
    await expect(carte.getByRole('button', { name: 'Ouvrir le verso' })).toHaveCount(0);

    await carte.getByRole('button', { name: 'Ouvrir le recto' }).click();
    await expect.poll(() => pieceOuverte).toBe(true);

    await carte.getByRole('button', { name: 'Valider' }).click();
    await expect.poll(() => validee).toBe(true);
    await expect(page.getByText('Identité validée. La personne en est informée par email.')).toBeVisible();
    await expect(page.getByText('Aucune pièce à vérifier pour le moment.')).toBeVisible();
  });

  test('refuser demande un motif d\'au moins 10 caractères', async ({ page }) => {
    let corps: Record<string, unknown> | null = null;
    await simuler(page, {
      'GET /api/admin/identites': { identites: [piece(6)] },
      'PUT /api/admin/identites/6/refuser': (route) => {
        corps = route.request().postDataJSON();
        return { message: 'Pièce refusée. La personne en est informée par email.' };
      },
    });
    await page.goto('/admin/identites');
    await page.getByRole('button', { name: /Refuser/ }).click();
    await page.getByLabel('Motif du refus (envoyé à la personne)').fill('Court');
    await page.getByRole('button', { name: 'Confirmer le refus' }).click();
    await expect(page.getByText('Le motif doit faire au moins 10 caractères.')).toBeVisible();
    expect(corps).toBeNull();

    await page.getByLabel('Motif du refus (envoyé à la personne)').fill(MOTIF);
    await page.getByRole('button', { name: 'Confirmer le refus' }).click();
    await expect.poll(() => corps).toEqual({ motif: MOTIF });
    await expect(page.getByText('Pièce refusée. La personne en est informée par email.')).toBeVisible();
  });
});
