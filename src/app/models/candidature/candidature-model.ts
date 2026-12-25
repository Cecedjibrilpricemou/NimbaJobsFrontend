/**
 * Candidature telle que renvoyée par l'API (lot 2).
 * - status       : "en_attente" | "vue" | "entretien" | "acceptee" | "refusee" (priorité 2)
 * - cv           : chemin interne du PDF (ou ancien texte libre)
 * - cv_est_fichier : true si un PDF téléchargeable est associé
 * - offre / user : présents selon l'écran (relations chargées par l'API)
 */
export type ModeEntretien = 'sur_place' | 'telephone' | 'lien' | 'visio'
export type ReponseEntretien = 'confirme' | 'autre_creneau'

import type { ExperienceVerifiee } from '../../services/experiences/experiences-service';

export interface CandidatureModel {
    /** Point 5 : dossier de stage ouvert à l'acceptation (stage / alternance) */
    stage?: { id: number; statut: string } | null;
    id: string
    user_id: string
    offre_id: string
    lettre_motivation: string
    cv: string
    cv_est_fichier?: boolean
    /** Lettre de motivation jointe en PDF (téléchargeable par l'entreprise et l'admin) */
    a_lettre_fichier?: boolean
    status: 'en_attente' | 'vue' | 'entretien' | 'acceptee' | 'refusee' | 'annulee' | 'retenue' | 'terminee' | 'cloturee' | string
    /** Lot A3.3 : petit boulot (retenu, terminé, annulé par la personne qui publie ou par le candidat) */
    retenue_le?: string | null
    terminee_le?: string | null
    annulee_par?: 'publieur' | 'candidat' | null
    /** Lot A3.3 : nom complet et téléphone de la personne qui publie, une fois retenu */
    contact?: { nom: string; telephone: string | null } | null
    /** Lot A2 : acceptation annulée par l'entreprise (date et motif, visibles par le candidat) */
    annulee_le?: string | null
    motif_annulation?: string | null
    /** Lot 6.1 : CV anonyme (identité cachée jusqu'à l'entretien) et notes internes */
    anonyme?: boolean
    libelle_anonyme?: string
    notes_count?: number
    /** Priorité 2 : message de l'entreprise au candidat, entretien, date de lecture */
    message_entreprise?: string | null
    date_entretien?: string | null
    lieu_entretien?: string | null
    /** Lot 6.2 : mode, lien https, durée, réponse de la personne candidate */
    mode_entretien?: ModeEntretien | null
    lien_entretien?: string | null
    duree_entretien?: number | null
    entretien_reponse?: ReponseEntretien | null
    entretien_reponse_le?: string | null
    entretien_reponse_message?: string | null
    vue_le?: string | null
    /** Lot 2 premium : jours d'attente sans réponse (null si l'entreprise a répondu ou prévu un entretien) */
    en_attente_depuis?: number | null
    /** Lot 2 premium : réponse automatique envoyée par la plateforme (statut « cloturee ») */
    reponse_auto?: boolean
    created_at: string
    updated_at: string
    offre?: {
        id: number
        titre: string
        location?: string
        duree?: string
        statut?: string
        date_debut?: string
        entreprise_id?: number
        entreprise?: { id: number; nom_entreprise: string }
        /** Lot A3.3 : petit boulot */
        type?: string
        debut_le?: string | null
        fin_le?: string | null
        quartier?: string | null
        pays?: string
        mode_travail?: string
        publie_par?: { nom: string; ville: string | null; identite_verifiee: boolean } | null
    }
    user?: {
        id: number
        email: string
        profile?: {
            nom: string | null; prenom: string | null; filiere?: string | null; niveau_etude?: string | null
            etablissement?: string | null; telephone?: string | null
            type_profil?: string | null; ville?: string | null; competences?: string[] | null
            disponibilite?: string | null; presentation?: string | null
            pays?: string | null; faculte?: string | null; domaine?: string | null; annee_diplome?: number | null
            poste?: string | null; experience?: string | null
            metier?: string | null; annees_experience?: number | null; quartier?: string | null; presentation_courte?: string | null
        } | null
        /** Lot 7.1 : expériences vérifiées non masquées par le candidat */
        experiences_verifiees?: ExperienceVerifiee[]
    }
}
export type CandidatureModels = CandidatureModel[]

export interface CandidatureResponseModel {
    message: string;
    candidature: CandidatureModel;
    /** Point 5 : dossier de stage ouvert par l'acceptation */
    stage_id?: number | null;
}
