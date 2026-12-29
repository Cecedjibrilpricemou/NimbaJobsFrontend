import { Reactivite } from '../../shared/reactivite/reactivite';

export interface OffreModel {
    id: string;
    /** null = offre publiée par l'admin pour un organisme sans compte (lot 2) */
    entreprise_id: number | null;
    /** Nom de l'organisme (offres publiées par l'admin) */
    organisme?: string | null;
    /** Collecte automatique : nom du site officiel d'où vient l'annonce */
    source_nom?: string | null;
    /** Page (https) où l'on postule hors de Nimba Jobs ; null = postuler sur Nimba Jobs */
    lien_candidature?: string | null;
    titre: string;
    /** Priorité 2 : stage | emploi | alternance | freelance ; lot 3 : bourse */
    type: 'stage' | 'emploi' | 'alternance' | 'freelance' | 'bourse' | 'petit_boulot';
    /** Bourse : ce qu'elle couvre (scolarite, allocation, logement, voyage, assurance) */
    couverture?: string[] | null;
    domaine: string | null;
    niveau_requis: string | null;
    /** Expérience demandée (null = non précisé) */
    experience?: 'debutant' | 'intermediaire' | 'confirme' | 'cadre' | null;
    description: string;
    location: string | null;
    /** Offres panafricaines : pays, mode de travail, devise de la rémunération */
    pays?: string | null;
    mode_travail?: 'sur_site' | 'hybride' | 'teletravail';
    duree: string;
    salaire: number;
    /** Lot Confiance : montant (salaire = montant ou minimum), à négocier, non rémunéré ; null = ancienne offre */
    remuneration?: 'montant' | 'a_negocier' | 'non_remunere' | null;
    salaire_max?: number | string | null;
    salaire_periode?: 'mois' | 'jour' | 'mission' | 'heure' | null;
    /** Lot A3.2 : petit boulot (catégorie, quartier, personnes recherchées, début et fin avec l'heure) */
    categorie?: string | null;
    quartier?: string | null;
    nombre_personnes?: number | null;
    debut_le?: string | null;
    fin_le?: string | null;
    user_id?: number | null;
    /** Particulier qui publie : prénom, initiale du nom et ville (jamais l'email) */
    publie_par?: { nom: string; ville: string | null; identite_verifiee: boolean } | null;
    devise?: string | null;
    statut: string;
    /** Lot Confiance : publiee, en_verification (cachée en attendant l'admin) ou retiree */
    moderation?: 'publiee' | 'en_verification' | 'retiree';
    date_debut: string;
    date_fin: string;
    /** Lot 2 premium : date limite choisie (null = la date de début) */
    date_limite_candidature?: string | null;
    /** Calculé par l'API : date limite passée, clôture manuelle ou offre terminée */
    candidatures_closes?: boolean;
    /** Fin des candidatures (fin de journée de la date limite) ; null pour un petit boulot */
    limite_candidature?: string | null;
    /** Lot 3.2 : offre « À la une » (mise en avant de 7 jours) */
    a_la_une?: boolean;
    a_la_une_jusqu_au?: string | null;
    /** Clôture manuelle par l'entreprise (définitive) */
    cloturee_le?: string | null;
    created_at: string;
    updated_at: string;
    /** null pour une offre d'organisme */
    entreprise: EntrepriseModel | null;
    entreprise_nom: string;
    /** Présents dans "Mes offres" (espace entreprise) — lot 4 */
    candidatures_count?: number;
    /** Lot 11.1 : vues de la page publique (liste « Mes offres ») */
    vues_total?: number | string | null;
    /** Lot 6.1 : identité des candidats cachée jusqu'à l'entretien */
    cv_anonyme?: boolean;
    /** Lot C2 : offre d'un cabinet pour le mandat d'un client */
    mandat_id?: number | null;
    client_confidentiel?: boolean;
    /** Lot C2 : client tel que le public le voit (jamais de nom s'il est confidentiel) */
    pour_client?: { confidentiel: boolean; nom: string | null } | null;
    candidatures_en_attente_count?: number;
    /** Lot 2 premium : candidatures sans réponse depuis plus de 10 jours */
    candidatures_en_retard_count?: number;
    /** Lot 2.2 premium : réactivité de l'entreprise (page publique de l'offre) */
    reactivite?: Reactivite | null;
}

export interface EntrepriseModel {
    id: number;
    user_id: number;
    nom_entreprise: string;
    localisation: string | null;
    pays?: string | null;
    contact: string;
    description: string | null;
    secteur_activite: string;
    facebook: string | null;
    linkedin: string | null;
    instagram: string | null;
    logo: string | null;
    favicon: string | null;
    statut: string;
    created_at: string;
    updated_at: string;
}



export type OffreModels = OffreModel[]

export interface AddOfferResponse {
    message: string;
    offre: OffreModel;
    entreprise_nom: string;
    is_admin: boolean;
}

export interface OffreResponse {
    message: string;
    offre: OffreModel;
  }
  
