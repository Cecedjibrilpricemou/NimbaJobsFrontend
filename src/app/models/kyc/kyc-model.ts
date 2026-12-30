/** KYC entreprise : formes des données renvoyées par l'API ("Mon dossier" et back-office). */

export type StatutDossier = 'brouillon' | 'en_cours' | 'a_completer' | 'valider' | 'annuler' | 'bloque';
export type StatutPiece = 'en_attente' | 'conforme' | 'non_conforme';

export interface DocumentKyc {
  id: number;
  nom_original: string;
  mime: string;
  taille: number;
  statut: StatutPiece;
  commentaire: string | null;
  verifie_le: string | null;
  updated_at: string;
}

export interface PieceKyc {
  type: string;
  libelle: string;
  obligatoire: boolean;
  document: DocumentKyc | null;
}

export interface EntrepriseKyc {
  id: number;
  nom_entreprise: string;
  forme_juridique: string | null;
  secteur_activite: string;
  localisation: string;
  pays: string | null;
  adresse_siege: string | null;
  site_web: string | null;
  contact: string;
  rccm: string | null;
  nif: string | null;
  numero_agrement: string | null;
  resp_prenom: string | null;
  resp_nom: string | null;
  resp_fonction: string | null;
  resp_email: string | null;
  resp_telephone: string | null;
  resp_representant_legal: boolean;
  statut: StatutDossier;
  motif_decision: string | null;
  decide_le: string | null;
  decide_par?: string | null;
  soumis_le: string | null;
  created_at: string;
}

export interface EvenementKyc {
  action: string;
  details: string | null;
  le: string;
  par: string | null;
}

export interface DossierKyc {
  entreprise: EntrepriseKyc;
  compte: { email: string; email_verifie: boolean; inscrit_le: string };
  formes: Record<string, string>;
  pieces: PieceKyc[];
  champs_manquants: string[];
  modifiable: boolean;
  historique: EvenementKyc[];
  /** Back-office uniquement : contrôles automatiques */
  alertes?: string[];
}

/** Données envoyées à l'inscription d'une entreprise. */
export interface InscriptionEntreprise {
  nom_entreprise: string;
  forme_juridique: string;
  secteur_activite: string;
  localisation: string;
  pays: string;
  adresse_siege: string;
  site_web: string | null;
  contact: string;
  rccm: string | null;
  nif: string | null;
  numero_agrement: string | null;
  resp_prenom: string;
  resp_nom: string;
  resp_fonction: string;
  resp_email: string;
  resp_telephone: string;
  resp_representant_legal: boolean;
  email: string;
  /** Absent avec Google : l'API choisit un mot de passe aléatoire */
  password?: string;
  /** Code d'inscription reçu au retour de Google */
  google_inscription?: string;
}

/** Formes juridiques (mêmes clés que l'API). */
export const FORMES_JURIDIQUES: { code: string; libelle: string }[] = [
  { code: 'sarl', libelle: 'SARL' },
  { code: 'sa', libelle: 'SA' },
  { code: 'sas', libelle: 'SAS' },
  { code: 'suarl', libelle: 'SUARL' },
  { code: 'ei', libelle: 'Entreprise individuelle' },
  { code: 'ong', libelle: 'ONG / association' },
  { code: 'public', libelle: 'Établissement public' },
  { code: 'informel', libelle: 'Activité informelle (atelier, boutique, artisan)' },
];

/** Identifiants légaux exigés selon la forme juridique. */
export function identifiantsRequis(forme: string | null | undefined): { rccm: boolean; nif: boolean; agrement: boolean } {
  if (forme === 'ong') return { rccm: false, nif: false, agrement: true };
  if (forme === 'public' || forme === 'informel') return { rccm: false, nif: false, agrement: false };
  return { rccm: true, nif: true, agrement: false };
}

/** Pièces justificatives (mêmes clés que l'API) avec une aide pour les trouver. */
export const PIECES_KYC: Record<string, { libelle: string; aide: string; icone: string }> = {
  rccm: { libelle: 'Registre du commerce (RCCM ou équivalent)', aide: 'Extrait ou attestation d\'immatriculation.', icone: 'ri-file-list-3-line' },
  nif: { libelle: 'Attestation du numéro fiscal (NIF, IFU, NINEA…)', aide: 'Document des impôts qui porte votre numéro.', icone: 'ri-hashtag' },
  agrement: { libelle: 'Récépissé ou agrément (ONG / association)', aide: 'Document officiel d\'enregistrement.', icone: 'ri-award-line' },
  identite: { libelle: 'Pièce d\'identité du responsable', aide: 'Carte d\'identité ou passeport, recto verso.', icone: 'ri-id-card-line' },
  mandat: { libelle: 'Mandat ou attestation d\'emploi', aide: 'Signé par le représentant légal.', icone: 'ri-quill-pen-line' },
  atelier: { libelle: 'Photo de l\'atelier ou de la boutique', aide: 'Une photo où l\'on voit votre lieu d\'activité.', icone: 'ri-store-3-line' },
  statuts: { libelle: 'Statuts de l\'entreprise', aide: 'Les règles de fonctionnement signées à la création.', icone: 'ri-book-2-line' },
};

/** Pièces obligatoires à l'inscription (même règle que l'API : Kyc::piecesObligatoires). */
export function piecesObligatoires(forme: string | null | undefined, representantLegal: boolean): string[] {
  const pieces = forme === 'ong' ? ['agrement', 'identite']
    : forme === 'public' ? ['identite', 'mandat']
    : forme === 'informel' ? ['identite', 'atelier']
    : ['rccm', 'nif', 'identite'];
  if (!representantLegal && !pieces.includes('mandat')) pieces.push('mandat');
  return pieces;
}

/** Libellés lisibles des champs (messages "champs manquants"). */
export const LIBELLES_CHAMPS: Record<string, string> = {
  nom_entreprise: "Nom de l'entreprise", forme_juridique: 'Forme juridique', secteur_activite: "Secteur d'activité",
  localisation: 'Ville', pays: 'Pays', adresse_siege: 'Adresse du siège', contact: 'Téléphone', rccm: 'Numéro RCCM', nif: 'NIF',
  numero_agrement: "Numéro d'agrément", resp_prenom: 'Prénom du responsable', resp_nom: 'Nom du responsable',
  resp_fonction: 'Fonction du responsable', resp_email: 'Email du responsable', resp_telephone: 'Téléphone du responsable',
};

/** Libellés de l'historique. */
export const ACTIONS_KYC: Partial<Record<string, { libelle: string; icone: string }>> = {
  inscription: { libelle: 'Compte créé', icone: 'ri-user-add-line' },
  informations_modifiees: { libelle: 'Informations modifiées', icone: 'ri-edit-line' },
  document_depose: { libelle: 'Pièce déposée', icone: 'ri-upload-2-line' },
  document_retire: { libelle: 'Pièce retirée', icone: 'ri-delete-bin-line' },
  dossier_soumis: { libelle: 'Dossier soumis', icone: 'ri-send-plane-line' },
  dossier_resoumis: { libelle: 'Dossier soumis à nouveau', icone: 'ri-send-plane-line' },
  document_conforme: { libelle: 'Pièce conforme', icone: 'ri-checkbox-circle-line' },
  document_non_conforme: { libelle: 'Pièce non conforme', icone: 'ri-close-circle-line' },
  complements_demandes: { libelle: 'Compléments demandés', icone: 'ri-question-answer-line' },
  validee: { libelle: 'Entreprise validée', icone: 'ri-shield-check-line' },
  refusee: { libelle: 'Demande refusée', icone: 'ri-forbid-line' },
  suspendue: { libelle: 'Entreprise suspendue', icone: 'ri-lock-line' },
  bloquee: { libelle: 'Entreprise bloquée', icone: 'ri-lock-line' },
  debloquee: { libelle: 'Entreprise débloquée', icone: 'ri-lock-unlock-line' },
  pieces_purgees: { libelle: 'Pièces supprimées (délai de conservation)', icone: 'ri-delete-bin-6-line' },
};

export const STATUTS_PIECE: Record<StatutPiece, { libelle: string; badge: string; icone: string }> = {
  en_attente: { libelle: 'En attente', badge: 'badge-statut badge-attente', icone: 'ri-time-line' },
  conforme: { libelle: 'Conforme', badge: 'badge-statut badge-acceptee', icone: 'ri-checkbox-circle-line' },
  non_conforme: { libelle: 'À remplacer', badge: 'badge-statut badge-refusee', icone: 'ri-close-circle-line' },
};

export function tailleLisible(octets: number): string {
  return octets < 1024 * 1024 ? `${Math.max(1, Math.round(octets / 1024))} Ko` : `${(octets / 1024 / 1024).toFixed(1)} Mo`;
}
