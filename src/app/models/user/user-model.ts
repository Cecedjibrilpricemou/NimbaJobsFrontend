import { Timestamp } from "rxjs"


export interface UserModel {
    id: string
    email: string
    role: Role
    created_at: Timestamp<Date>
    updated_at: Timestamp<Date>
}
/**
 * Profil étudiant. Tous les champs peuvent être null : un profil vide est
 * créé automatiquement à l'inscription (l'étudiant le complète ensuite).
 */
export interface ProfilUtilisateur {
    nom: string | null;
    prenom: string | null;
    niveau_etude: string | null;
    filiere: string | null;
    etablissement: string | null;
    sexe: string | null;
    /** AAAA-MM-JJ — jamais montrée aux entreprises */
    date_naissance?: string | null;
    telephone: string | null;
    /** Priorité 2 : profil enrichi */
    type_profil?: 'etudiant' | 'diplome' | 'professionnel' | null;
    ville?: string | null;
    competences?: string[] | null;
    disponibilite?: string | null;
    presentation?: string | null;
    /** Lot 7.1 : profil métier, sans CV */
    metier?: string | null;
    annees_experience?: number | null;
    quartier?: string | null;
    presentation_courte?: string | null;
    /** Profil selon le type : pays, faculté, domaine, diplôme, poste, expérience */
    pays?: string | null;
    faculte?: string | null;
    domaine?: string | null;
    annee_diplome?: number | null;
    poste?: string | null;
    experience?: string | null;
    /** true si un CV est enregistré dans le profil (le chemin n'est jamais exposé) */
    a_un_cv?: boolean;
    /** Lettre de motivation type enregistrée dans le profil */
    a_une_lettre?: boolean;
    /** Point 1 : recevoir par email les nouvelles offres qui correspondent au profil */
    alertes_email?: boolean;
}

export type UserModels = UserModel[]

/* export interface People {
    name: string
    skin_color: string,
    gender: string
    films: []
}

export type Peoples = {
    results: People[]
} */

/** Étudiant tel que renvoyé par /etudiantliste (vue admin, lot 4). */
export type Users = {
    id: string;
    email: string;
    role: string;
    created_at?: string;
    candidatures_count?: number;
    /** Lot A3.2 : compte candidat bloqué par l'admin */
    bloque_le?: string | null;
    motif_blocage?: string | null;
    profile: {
        nom: string | null;
        prenom: string | null;
        filiere?: string | null;
        niveau_etude?: string | null;
        etablissement?: string | null;
        telephone?: string | null;
        type_profil?: string | null;
        pays?: string | null;
        faculte?: string | null;
        domaine?: string | null;
        annee_diplome?: number | null;
        poste?: string | null;
        experience?: string | null;
    } | null;
};

export type UserList = {
    status: string
    liste_des_etudiants: Users[]
}

enum Role {
    admin,
    entreprise,
    etudiant
}

export interface LoginUser {
    email: string
    password: string
    /** Portail utilisé : candidat, pro ou admin (contrôlé par l'API) */
    espace?: 'candidat' | 'pro' | 'admin'
}

/** Étape 1 de la connexion : mot de passe correct, code envoyé par email. */
export interface DemandeOtp {
    otp_requis: true
    challenge: string
    email_masque: string
    /** secondes */
    expire_dans: number
    renvoi_dans: number
    /** Admins, application d'authentification exigée : le code vient de l'application (pas d'email) */
    mode?: 'email' | 'application'
    /** Application pas encore configurée : QR code à scanner d'abord */
    configuration_requise?: boolean
}

/** QR code de l'application d'authentification, et clé à taper à la main. */
export interface ConfigurationApplication {
    qr: string
    cle: string
}

export type TokenUser = {
    /** Absent pour une entreprise pas encore validée (voir verification_entreprise) */
    access_token: string
    expires_in: string | number
    role: string;
    email: string;
    /** Entreprise : statut du dossier KYC (brouillon, en_cours, a_completer, valider, annuler) */
    statut_entreprise?: string | null;
    /** Conditions d'utilisation à accepter (nouvelle version ou compte ancien) */
    cgu_a_accepter?: boolean;
    /** Entreprise non validée : le code a seulement vérifié l'email, pas de connexion */
    verification_entreprise?: boolean;
    message?: string;
    /** Lot 4.1 : rôle et permissions dans l'entreprise (propriétaire ou membre) */
    droits?: DroitsEntreprise | null;
    /** Application d'authentification configurée à l'instant : codes de secours, montrés une seule fois */
    codes_secours?: string[] | null;
}

/** Lot 4.1 : permissions d'un membre d'entreprise (mêmes clés que l'API) */
export type PermissionEntreprise = 'offres' | 'candidatures' | 'decider' | 'stages' | 'profil' | 'membres' | 'abonnement' | 'historique'
    | 'bureau' | 'bureau_gerer' | 'mandats';

export interface DroitsEntreprise {
    proprietaire: boolean;
    role: string;
    libelle_role: string;
    permissions: PermissionEntreprise[];
    lecture_seule: boolean;
    entreprise: string | null;
    /** Lot C1 : compte cabinet (recrutement pour des clients) */
    cabinet?: boolean;
}

/** Retour de Google, inscription à terminer : ce que Google a donné */
export interface InscriptionGoogle {
    email: string;
    prenom: string | null;
    nom: string | null;
    espace: 'candidat' | 'pro';
    offre: number | null;
}

/** GET /me : ce que l'écran "Mes données" utilise */
export interface MonCompte {
    email: string;
    role: string;
    google_relie: boolean;
    mot_de_passe_choisi: boolean;
}
