import { expect, test } from '@playwright/test';
import { connecter, simuler } from './outils';

/** Lot 11.2 : formule candidat Plus, parrainage des organisations, suivi public. */
const TARIFS = { prix: [{ mois: 3, prix: 30000 }, { mois: 12, prix: 90000 }], devise: 'GNF',
  paiement: { orange_money: '+224 620 00 00 00', mtn: null, titulaire: 'Nimba Jobs SARL' } };
const SANS_PLUS = { actif: false, plus: null, demande: null, refus: null, tarifs: TARIFS, stats: null };
const STATS = { jours: 30, apparitions_cvtheque: 14, contacts_recus: 2, candidatures_ouvertes: 3, candidatures_envoyees: 5 };
const JETON = 'a'.repeat(40);

test.describe('Candidat', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'etudiant');
  });

  test('déclarer un paiement Mobile Money', async ({ page }) => {
    const envois: unknown[] = [];
    await simuler(page, {
      'GET /api/plus': SANS_PLUS,
      'POST /api/plus/demande': (route) => {
        envois.push(route.request().postDataJSON());
        return { statut: 201, corps: { ...SANS_PLUS, message: 'Merci. Votre paiement est en cours de vérification (référence NJ-ABCDE).',
          demande: { reference: 'NJ-ABCDE', mois: 12, montant: 90000, devise: 'GNF', operateur: 'orange', le: '2026-12-25T10:00:00Z' } } };
      },
    });
    await page.goto('/dashboardetudiant/plus');
    await expect(page.getByText('Votre candidature n\'est jamais mise devant celle des autres', { exact: false })).toBeVisible();
    await expect(page.getByText('+224 620 00 00 00')).toBeVisible();
    await expect(page.locator('#plus-operateur option')).toHaveCount(1);
    await page.locator('label[for=plus-12]').click();
    await page.getByLabel('Numéro de transaction').fill('MP2501.1234');
    await page.getByRole('button', { name: 'J\'ai payé, vérifier mon paiement' }).click();
    await expect.poll(() => envois[0]).toEqual({ mois: 12, operateur: 'orange', numero_transaction: 'MP2501.1234' });
    await expect(page.locator('[data-test=plus-demande]')).toContainText('NJ-ABCDE');
    await expect(page.locator('[data-test=form-plus]')).toHaveCount(0);
  });

  test('Plus actif : statistiques du profil ; code d\'une organisation', async ({ page }) => {
    await simuler(page, {
      'GET /api/plus': { ...SANS_PLUS, actif: true, plus: { debut_le: '2026-12-01T00:00:00Z', fin_le: '2027-06-01T00:00:00Z', origine: 'parrainage' }, stats: STATS },
      'POST /api/plus/code': { statut: 422, corps: { message: 'Vous avez déjà utilisé ce code.' } },
    });
    await page.goto('/dashboardetudiant/plus');
    await expect(page.locator('[data-test=plus-actif]')).toContainText('2027');
    await expect(page.locator('[data-test=plus-actif]')).toContainText('organisation partenaire');
    await expect(page.locator('[data-test=stats-plus]')).toContainText('14');
    await expect(page.getByRole('heading', { name: 'Prolonger Plus' })).toBeVisible();
    await page.locator('#plus-code').fill('abcd2345');
    await page.getByRole('button', { name: 'Utiliser' }).click();
    await expect(page.getByText('Vous avez déjà utilisé ce code.')).toBeVisible();
  });

  test('pas encore en vente : seul le code est proposé', async ({ page }) => {
    await simuler(page, { 'GET /api/plus': { ...SANS_PLUS, tarifs: { ...TARIFS, prix: [] } } });
    await page.goto('/dashboardetudiant/plus');
    await expect(page.locator('[data-test=plus-pas-en-vente]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Utiliser' })).toBeVisible();
  });
});

test.describe('Admin', () => {
  test.beforeEach(async ({ page }) => {
    await connecter(page, 'admin');
  });

  test('valider un paiement puis créer un parrainage', async ({ page }) => {
    let valide = false;
    const crees: unknown[] = [];
    const demande = { id: 4, mois: 3, origine: 'paiement', reference: 'NJ-ABCDE', operateur: 'orange', numero_transaction: 'MP2501.1234',
      montant: 30000, devise: 'GNF', debut_le: null, fin_le: null, created_at: '2026-12-25T10:00:00Z',
      user: { id: 9, email: 'awa@exemple.com', profile: { prenom: 'Awa', nom: 'Diallo' } }, parrainage: null };
    await simuler(page, {
      'GET /api/admin/plus': (route) => {
        const onglet = new URL(route.request().url()).searchParams.get('onglet');
        if (onglet === 'parrainages') {
          return { onglet, compteurs: { demandes: 0, actifs: 1, parrainages: 1 }, lignes: crees.length ? [{ id: 1, nom_organisation: 'ONG Jeunesse', type: 'ong',
            email_contact: null, places: 20, mois: 6, code: 'ABCD2345', jeton_suivi: JETON, expire_le: null, actif: true, utilisees: 0 }] : [] };
        }
        return { onglet: 'demandes', compteurs: { demandes: valide ? 0 : 1, actifs: 0, parrainages: 0 }, lignes: valide ? [] : [demande] };
      },
      'POST /api/admin/plus/4/valider': () => { valide = true; return { message: 'Paiement validé : Plus est activé.' }; },
      'POST /api/admin/parrainages': (route) => { crees.push(route.request().postDataJSON()); return { statut: 201, corps: { message: 'Parrainage créé. Code à donner aux jeunes : ABCD2345.' } }; },
    });
    await page.goto('/admin/plus');
    await expect(page.locator('[data-test=demande-plus]')).toContainText('Awa Diallo');
    await expect(page.locator('[data-test=demande-plus]')).toContainText('MP2501.1234');
    await page.locator('[data-test=valider-plus]').click();
    await expect(page.getByText('Aucun paiement à vérifier.')).toBeVisible();

    await page.locator('[data-test=onglet-parrainages]').click();
    await page.getByLabel('Organisation').fill('ONG Jeunesse');
    await page.getByRole('button', { name: 'Créer le code' }).click();
    await expect.poll(() => crees[0]).toEqual({ nom_organisation: 'ONG Jeunesse', type: 'ong', email_contact: null, places: 20, mois: 6, expire_le: null });
    await expect(page.locator('[data-test=parrainage]')).toContainText('ABCD2345');
  });
});

test('suivi public d\'un parrainage : chiffres seulement', async ({ page }) => {
  await simuler(page, {
    [`GET /api/public/parrainages/${JETON}`]: { organisation: 'ONG Jeunesse', places: 20, utilisees: 2, actives: 2, mois: 6, ouvert: true,
      expire_le: null, resultats: null, seuil: 3 },
  });
  await page.goto(`/parrainage/${JETON}`);
  await expect(page.getByRole('heading', { name: 'ONG Jeunesse' })).toBeVisible();
  await expect(page.locator('[data-test=suivi-places]')).toContainText('2 / 20');
  await expect(page.locator('[data-test=suivi-masque]')).toContainText('3 jeunes');
  await page.goto('/parrainage/pas-un-jeton');
  await expect(page.getByText('Ce lien de suivi n\'existe pas.')).toBeVisible();
});
