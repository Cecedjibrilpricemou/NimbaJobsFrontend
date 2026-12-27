/** Messagerie de contact : messages de l'accueil, réponses de l'équipe et du visiteur */
export type StatutMessage = 'nouveau' | 'lu' | 'repondu' | 'archive';
export type ProfilContact = 'candidat' | 'entreprise' | 'cabinet' | 'ecole' | 'autre';

/** Formulaire de l'accueil (site_web = piège anti-robots, laissé vide) */
export interface NouveauMessage {
  nom: string;
  email: string;
  profil: ProfilContact | null;
  sujet: string;
  message: string;
  site_web?: string;
}

export interface MessageModel {
  id: number;
  user_id?: number | null;
  nom: string;
  email: string;
  profil: ProfilContact | null;
  sujet: string;
  message: string;
  statut: StatutMessage;
  lu_le: string | null;
  derniere_activite_le: string | null;
  reponses_count?: number;
  created_at: string;
  updated_at: string;
}

export interface ReponseMessage {
  id: number;
  auteur: 'equipe' | 'visiteur';
  contenu: string;
  created_at: string;
  par: string;
}

export interface MessageDetail extends MessageModel {
  reponses: ReponseMessage[];
  lien_actif: boolean;
}

export interface PageMessages {
  data: MessageModel[];
  current_page: number;
  last_page: number;
  total: number;
  compteurs: Record<StatutMessage, number>;
}

/** Ce que voit le visiteur par le lien reçu (jamais l'identité de l'équipe) */
export interface ConversationPublique {
  nom: string;
  sujet: string;
  message: string;
  created_at: string;
  expire_le: string | null;
  reponses: { auteur: 'equipe' | 'visiteur'; contenu: string; created_at: string }[];
}

export const PROFILS_CONTACT: { valeur: ProfilContact; libelle: string }[] = [
  { valeur: 'candidat', libelle: 'Candidat' },
  { valeur: 'entreprise', libelle: 'Entreprise' },
  { valeur: 'cabinet', libelle: 'Cabinet' },
  { valeur: 'ecole', libelle: 'École' },
  { valeur: 'autre', libelle: 'Autre' },
];
