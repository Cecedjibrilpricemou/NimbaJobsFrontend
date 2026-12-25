export interface EntrepriseModel {
    id?: string; // optionnel à la création
    user_id?: string; // si tu veux le garder côté admin
    nom_entreprise: string;
    contact: string;
    email: string;
    password?: string; // optionnel si déjà connecté
    location: string;
    secteur_activite: string;
    description?: string;
    facebook?: string;
    linkedin?: string;
    instagram?: string;
    logo?: string;
    favicon?: string;
    statut?: 'valider' | 'en_cours' | 'annuler' | 'bloque' | 'brouillon' | 'a_completer';

}
/* export type mesentreprise = {
    id: string;
    nom_entreprise: string;
    contact: string;
    email: string;
    location: string;
    secteur_activite: string;
    statut: 'valider' | 'en_cours' | 'annuler' | 'bloque' | 'brouillon' | 'a_completer';
} */
/** Compte entreprise tel que renvoyé par /entrepriseliste (vue admin, lot 4). */
import { Reactivite } from '../../shared/reactivite/reactivite';

export type mesentreprise = {
    id: string; // id du user
    email: string;
    role: string;
    created_at?: string;
    entreprise: {
        id: string;
        user_id: string;
        nom_entreprise: string;
        contact: string;
        secteur_activite: string;
        localisation?: string | null;
        /** en_cours = en attente de validation, valider = validée, annuler = refusée */
        statut: 'valider' | 'en_cours' | 'annuler' | 'bloque' | 'brouillon' | 'a_completer';
    } | null;
    /** Lot 2.2 premium : taux et délai de réponse (null sous 5 candidatures) */
    reactivite?: Reactivite | null;
};

export type ListeEntreprise = {
    status: string,
    //je creer un tableau de type entreprise model
    liste_des_entreprises: mesentreprise[]
}
