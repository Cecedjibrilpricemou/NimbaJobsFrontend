import { Page, Route } from '@playwright/test';

/**
 * Point 13 — API simulée pour les tests navigateur.
 * Données fictives et neutres ; chaque test peut ajouter ses propres réponses
 * (prioritaires) avec simuler(page, { 'GET /api/...': corps }).
 */
type Reponse = unknown | { statut: number; corps: unknown };
export type Simulations = Record<string, Reponse | ((route: Route) => Reponse)>;

const entreprise = { id: 7, nom_entreprise: 'Atelier Numérique Test', secteur_activite: 'Informatique', localisation: 'Kaloum', logo: null };

export const OFFRES = [
  {
    id: 101, entreprise_id: 7, titre: 'Stage développeur Angular', description: 'Développement d’interfaces Angular.',
    location: 'Conakry', pays: 'Guinée', mode_travail: 'sur_site', duree: '3 mois', salaire: null, devise: null,
    statut: 'en_cours', date_debut: '2026-11-01', date_fin: '2027-03-01', type: 'stage', domaine: 'Informatique',
    niveau_requis: 'Licence (Bac+3)', experience: 'debutant', created_at: '2026-11-01T08:00:00Z', entreprise, entreprise_nom: entreprise.nom_entreprise,
  },
  {
    id: 102, entreprise_id: 7, titre: 'Comptable junior', description: 'Tenue de la comptabilité.',
    location: 'Dakar', pays: 'Sénégal', mode_travail: 'hybride', duree: 'CDI', salaire: '450000', devise: 'XOF',
    statut: 'en_cours', date_debut: '2026-11-15', date_fin: '2027-06-01', type: 'emploi', domaine: 'Finance et comptabilité',
    niveau_requis: 'Master', experience: 'intermediaire', created_at: '2026-11-10T08:00:00Z', entreprise, entreprise_nom: entreprise.nom_entreprise,
  },
];

/** Lot 3 : bourse d'études publiée par l'admin pour un organisme (lien externe) */
export const BOURSE = {
  id: 104, entreprise_id: null, entreprise: null, organisme: 'Fondation Exemple', entreprise_nom: 'Fondation Exemple',
  titre: 'Bourse de master en santé publique', description: 'Bourse complète pour un master de deux ans.',
  location: 'Rabat', pays: 'Maroc', mode_travail: 'sur_site', duree: '2 ans', salaire: null, devise: null,
  statut: 'en_cours', date_debut: '2026-11-01', date_fin: '2027-02-15', type: 'bourse', domaine: 'Santé',
  niveau_requis: 'Licence (Bac+3)', experience: null, couverture: ['scolarite', 'logement'],
  lien_candidature: 'https://exemple.org/bourses', created_at: '2026-11-20T08:00:00Z',
};

export const PARAMETRES = {
  nom_plateforme: 'EmploiStage', slogan: 'Stages et premiers emplois en Afrique',
  description_courte: 'La plateforme panafricaine qui rapproche étudiants, jeunes diplômés et entreprises autour des stages et des premiers emplois.',
  titre_onglet: 'EmploiStage — tests', logo_url: null,
  photo_accueil_1: null, photo_accueil_2: null, photo_accueil_3: null, photo_entreprises: null, photo_connexion: null, photo_connexion_pro: null, telephone: null, email_contact: null, adresse: null,
  facebook: null, linkedin: null, instagram: null, whatsapp: null,
  accueil_titre_1: 'Trouvez votre stage.', accueil_titre_2: 'Recrutez vos futurs talents.',
  accueil_sous_titre: 'Sous-titre de test.', etudiants_titre: 'Étudiants & jeunes diplômés', etudiants_points: [],
  entreprises_titre: 'Entreprises & recruteurs', entreprises_points: [], faq: [], cta_titre: 'Prêt à démarrer ?', cta_texte: '',
  environnement: 'testing',
};

/** « Nos formules » : tarifs publics (prix du back-office, jamais de numéro de paiement) */
export const TARIFS = {
  formules: [
    { formule: 'gratuit', offres_ouvertes: 3, membres: 1, historique_jours: 90, export_historique: false, credits_par_mois: 0, roles_personnalises: true, modeles_messages: 3 },
    { formule: 'pro', offres_ouvertes: null, membres: 5, historique_jours: null, export_historique: true, credits_par_mois: 2, roles_personnalises: true, modeles_messages: 20 },
    { formule: 'entreprise', offres_ouvertes: null, membres: 20, historique_jours: null, export_historique: true, credits_par_mois: 6, roles_personnalises: true, modeles_messages: 20 },
  ],
  pass: [
    { formule: 'pro', mois: 6, prix: 300000, credits_inclus: 12 },
    { formule: 'pro', mois: 12, prix: 540000, credits_inclus: 24 },
    { formule: 'entreprise', mois: 12, prix: 1200000, credits_inclus: 72 },
  ],
  packs: [{ credits: 5, prix: 50000 }],
  devise: 'GNF', validite_credits_mois: 12, operateurs: { orange_money: true, mtn: false },
};

const PAR_DEFAUT: Simulations = {
  'GET /api/public/tarifs': TARIFS,
  'GET /api/parametres': PARAMETRES,
  'GET /api/offre': OFFRES,
  'GET /api/nombre-etudiants': { nombre_etudiants: 12 },
  'GET /api/nombre-entreprises': { nombre_entreprises: 3 },
  // Lot C3 : demandes d'accord des cabinets (bloc de « Mes candidatures »)
  'GET /api/presentations': { presentations: [] },
};

/** Intercepte /api/** : simulations du test, puis valeurs par défaut, sinon 404 (repéré par le test). */
export async function simuler(page: Page, propres: Simulations = {}): Promise<string[]> {
  const inconnus: string[] = [];
  const toutes = { ...PAR_DEFAUT, ...propres };
  await page.route('**/api/**', async (route) => {
    const requete = route.request();
    const chemin = new URL(requete.url()).pathname;
    const cle = `${requete.method()} ${chemin}`;
    let reponse = toutes[cle];
    if (reponse === undefined) {
      inconnus.push(cle);
      return route.fulfill({ status: 404, json: { message: 'Non simulé' } });
    }
    if (typeof reponse === 'function') reponse = (reponse as (r: Route) => Reponse)(route);
    const r = reponse as { statut?: number; corps?: unknown };
    if (r && typeof r === 'object' && 'statut' in r && 'corps' in r) {
      return route.fulfill({ status: r.statut, json: r.corps });
    }
    return route.fulfill({ status: 200, json: reponse });
  });
  return inconnus;
}

/** Session factice (le garde de route ne lit que le stockage local ; l'API est simulée). */
export async function connecter(page: Page, role: 'admin' | 'entreprise' | 'etudiant'): Promise<void> {
  await page.addInitScript((r) => {
    localStorage.setItem('token_key', 'jeton-de-test');
    localStorage.setItem('user_role', r);
    localStorage.setItem('user_email', `${r}@exemple.test`);
    localStorage.setItem('token_expires_at', String(Date.now() + 3_600_000));
    if (r === 'entreprise') localStorage.setItem('statut_entreprise', 'valider');
  }, role);
}
