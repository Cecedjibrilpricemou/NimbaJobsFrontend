/** Libellés et couleurs du statut de validation d'un compte entreprise. */
export const STATUTS_ENTREPRISE: Record<string, { libelle: string; badge: string; icone: string }> = {
  brouillon:   { libelle: 'Dossier incomplet', badge: 'badge-statut badge-vue', icone: 'ri-draft-line' },
  en_cours:    { libelle: 'À examiner', badge: 'badge-statut badge-attente',  icone: 'ri-time-line' },
  a_completer: { libelle: 'À compléter', badge: 'badge-statut badge-entretien', icone: 'ri-question-answer-line' },
  valider:  { libelle: 'Validée',   badge: 'badge-statut badge-acceptee', icone: 'ri-checkbox-circle-line' },
  annuler:  { libelle: 'Refusée',   badge: 'badge-statut badge-refusee',  icone: 'ri-close-circle-line' },
  bloque:   { libelle: 'Bloquée',   badge: 'badge-statut badge-refusee',  icone: 'ri-lock-line' },
};

export function infoStatutEntreprise(statut: string | undefined) {
  return STATUTS_ENTREPRISE[statut ?? 'en_cours'] ?? STATUTS_ENTREPRISE['en_cours'];
}
