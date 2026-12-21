/**
 * Candidature telle que renvoyée par l'API (lot 2).
 * - status       : "en_attente" | "vue" | "entretien" | "acceptee" | "refusee" (priorité 2)
 * - cv           : chemin interne du PDF (ou ancien texte libre)
 * - cv_est_fichier : true si un PDF téléchargeable est associé
 * - offre / user : présents selon l'écran (relations chargées par l'API)
 */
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
    status: 'en_attente' | 'vue' | 'entretien' | 'acceptee' | 'refusee' | 'annulee' | string
    /** Lot A2 : acceptation annulée par l'entreprise (date et motif, visibles par le candidat) */
    annulee_le?: string | null
    motif_annulation?: string | null
    /** Priorité 2 : message de l'entreprise au candidat, entretien, date de lecture */
    message_entreprise?: string | null
    date_entretien?: string | null
    lieu_entretien?: string | null
    vue_le?: string | null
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
        } | null
    }
}
export type CandidatureModels = CandidatureModel[]

export interface CandidatureResponseModel {
    message: string;
    candidature: CandidatureModel;
    /** Point 5 : dossier de stage ouvert par l'acceptation */
    stage_id?: number | null;
}
