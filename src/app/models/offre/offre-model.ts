export interface OffreModel {
    id: string;
    entreprise_id: number;
    titre: string;
    /** Priorité 2 : stage | emploi | alternance | freelance */
    type: 'stage' | 'emploi' | 'alternance' | 'freelance';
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
    devise?: string | null;
    statut: string;
    date_debut: string;
    date_fin: string;
    created_at: string;
    updated_at: string;
    entreprise: EntrepriseModel;
    entreprise_nom: string;
    /** Présents dans "Mes offres" (espace entreprise) — lot 4 */
    candidatures_count?: number;
    candidatures_en_attente_count?: number;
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
  
