/**
 * Lot Confiance : règle d'or, motifs de signalement et décisions de l'admin.
 * Mêmes valeurs que l'API (Signalement::MOTIFS, Moderation::DECISIONS).
 */

/**
 * Affichée sur la page d'une offre, le formulaire de candidature et le pied de page.
 * {plateforme} = nom choisi par l'admin : t(REGLE_OR, { plateforme }).
 */
export const REGLE_OR = 'Sur {plateforme}, on ne paie jamais pour postuler. Si une entreprise vous demande de l\'argent, signalez l\'offre.';

/** Variante pour un petit boulot publié par une personne (lot A3.2). */
export const REGLE_OR_PETIT_BOULOT = 'Sur {plateforme}, on ne paie jamais pour répondre à un petit boulot. Si quelqu\'un vous demande de l\'argent, signalez l\'annonce.';

export type MotifSignalement = 'demande_argent' | 'fausse_entreprise' | 'offre_trompeuse' | 'contenu_choquant' | 'autre';

export const MOTIFS_SIGNALEMENT: { valeur: MotifSignalement; libelle: string; aide: string }[] = [
  { valeur: 'demande_argent', libelle: "Demande d'argent", aide: 'Frais de dossier, de formation, de visa, paiement par Mobile Money…' },
  { valeur: 'fausse_entreprise', libelle: 'Fausse entreprise', aide: "L'entreprise n'existe pas ou se fait passer pour une autre." },
  { valeur: 'offre_trompeuse', libelle: 'Offre trompeuse', aide: 'Le poste, le salaire ou le lieu ne correspondent pas à la réalité.' },
  { valeur: 'contenu_choquant', libelle: 'Contenu choquant', aide: 'Propos insultants, discriminatoires ou inappropriés.' },
  { valeur: 'autre', libelle: 'Autre', aide: 'Expliquez ce qui ne va pas.' },
];

export type DecisionModeration = 'retablir' | 'retirer' | 'suspendre';

export const DECISIONS_MODERATION: { valeur: DecisionModeration; libelle: string; icone: string; classe: string }[] = [
  { valeur: 'retablir', libelle: "Rétablir l'offre", icone: 'ri-checkbox-circle-line', classe: 'btn-success' },
  { valeur: 'retirer', libelle: "Retirer l'offre", icone: 'ri-close-circle-line', classe: 'btn-outline-danger' },
  { valeur: 'suspendre', libelle: "Suspendre l'entreprise", icone: 'ri-forbid-2-line', classe: 'btn-danger' },
];

/** Libellé de l'état de modération d'une offre (espace entreprise et admin) */
export function infoModeration(moderation?: string | null): { libelle: string; badge: string; icone: string } | null {
  if (moderation === 'en_verification') return { libelle: 'En vérification', badge: 'badge-statut badge-attente', icone: 'ri-time-line' };
  if (moderation === 'retiree') return { libelle: 'Retirée par l\'équipe', badge: 'badge-statut badge-refusee', icone: 'ri-close-circle-line' };
  return null;
}
