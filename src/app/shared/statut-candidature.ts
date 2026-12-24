/**
 * Libellés et couleurs des statuts de candidature, partagés par tous les écrans.
 *
 * L'API renvoie les valeurs techniques "en_attente" | "acceptee" | "refusee".
 * Avant, l'écran comparait avec "Acceptée" / "Refusée" (jamais égaux) :
 * toutes les candidatures s'affichaient en jaune, quel que soit leur statut.
 */
export type StatutCandidature = 'en_attente' | 'vue' | 'entretien' | 'acceptee' | 'refusee' | 'annulee' | 'retenue' | 'terminee' | 'cloturee';

/**
 * Priorité 2 — suivi réel : reçue -> vue -> entretien -> acceptée | refusée.
 * "libelleCandidat" : formulation affichée au candidat (plus parlante pour lui).
 */
export const STATUTS_CANDIDATURE: Record<StatutCandidature, { libelle: string; libelleCandidat: string; badge: string; icone: string }> = {
  en_attente: { libelle: 'Nouvelle',  libelleCandidat: 'Envoyée',          badge: 'badge-statut badge-attente',   icone: 'ri-mail-send-line' },
  vue:        { libelle: 'Vue',       libelleCandidat: 'Consultée',        badge: 'badge-statut badge-vue',       icone: 'ri-eye-line' },
  entretien:  { libelle: 'Entretien', libelleCandidat: 'Entretien prévu',  badge: 'badge-statut badge-entretien', icone: 'ri-calendar-event-line' },
  acceptee:   { libelle: 'Acceptée',  libelleCandidat: 'Acceptée',         badge: 'badge-statut badge-acceptee',  icone: 'ri-checkbox-circle-line' },
  refusee:    { libelle: 'Refusée',   libelleCandidat: 'Non retenue',      badge: 'badge-statut badge-refusee',   icone: 'ri-close-circle-line' },
  // Lot A2 : l'entreprise est revenue sur son acceptation (motif obligatoire, montré au candidat)
  annulee:    { libelle: 'Acceptation annulée', libelleCandidat: 'Acceptation annulée', badge: 'badge-statut badge-refusee', icone: 'ri-arrow-go-back-line' },
  // Lot A3.3 : petits boulots (pas d'entretien : on retient directement)
  retenue:    { libelle: 'Retenue',   libelleCandidat: 'Retenue',          badge: 'badge-statut badge-acceptee',  icone: 'ri-user-star-line' },
  terminee:   { libelle: 'Terminée',  libelleCandidat: 'Mission terminée', badge: 'badge-statut badge-vue',       icone: 'ri-flag-2-line' },
  // Lot 2 premium : réponse automatique quand l'entreprise n'a pas répondu à temps
  cloturee:   { libelle: 'Clôturée sans réponse', libelleCandidat: "Clôturée sans réponse de l'entreprise", badge: 'badge-statut badge-refusee', icone: 'ri-time-line' },
};

/** Lot A3.3 : libellés d'une réponse à un petit boulot (vue du candidat) */
export function infoStatutPetitBoulot(status: string, annuleePar?: string | null) {
  if (status === 'annulee') {
    return { ...STATUTS_CANDIDATURE.annulee, libelleCandidat: annuleePar === 'candidat' ? 'Désistement' : 'Participation annulée' };
  }
  if (status === 'refusee') return { ...STATUTS_CANDIDATURE.refusee, libelleCandidat: 'Non retenue' };
  if (status === 'cloturee') return { ...STATUTS_CANDIDATURE.cloturee, libelle: 'Non retenue', libelleCandidat: 'Mission commencée, non retenue' };
  return infoStatut(status);
}

export function infoStatut(status: string) {
  return STATUTS_CANDIDATURE[status as StatutCandidature] ?? STATUTS_CANDIDATURE.en_attente;
}

/** Étapes de la frise de suivi (la dernière dépend de la décision). */
/** aEuEntretien : false si l'entreprise a décidé sans entretien (étape alors grisée). */
export function etapesSuivi(status: string, aEuEntretien = true): { libelle: string; icone: string; etat: 'fait' | 'actuel' | 'avenir' | 'refus' }[] {
  const ordre = ['en_attente', 'vue', 'entretien', 'decision'];
  const refus = status === 'refusee' || status === 'annulee' || status === 'cloturee';
  const position = status === 'acceptee' || refus ? 3 : Math.max(ordre.indexOf(status), 0);
  const decision = refus
    ? (status === 'annulee' ? { libelle: 'Acceptation annulée', icone: 'ri-arrow-go-back-line' }
      : status === 'cloturee' ? { libelle: 'Clôturée sans réponse', icone: 'ri-time-line' }
      : { libelle: 'Non retenue', icone: 'ri-close-circle-line' })
    : { libelle: status === 'acceptee' ? 'Acceptée' : 'Décision', icone: 'ri-checkbox-circle-line' };
  return [
    { libelle: 'Envoyée', icone: 'ri-mail-send-line' },
    { libelle: 'Consultée', icone: 'ri-eye-line' },
    { libelle: 'Entretien', icone: 'ri-calendar-event-line' },
    decision,
  ].map((e, i) => ({
    ...e,
    etat: i === 2 && position === 3 && !aEuEntretien ? 'avenir'
      : i < position ? 'fait' : i === position ? (refus ? 'refus' : status === 'acceptee' ? 'fait' : 'actuel') : 'avenir',
  }));
}

/** Lot A3.3 : frise d'une réponse à un petit boulot : envoyée -> consultée -> retenue -> mission terminée */
export function etapesPetitBoulot(status: string): { libelle: string; icone: string; etat: 'fait' | 'actuel' | 'avenir' | 'refus' }[] {
  const nonRetenue = status === 'refusee' || status === 'cloturee';
  const etapes = [
    { libelle: 'Envoyée', icone: 'ri-mail-send-line' },
    { libelle: 'Consultée', icone: 'ri-eye-line' },
    { libelle: nonRetenue ? 'Non retenue' : 'Retenue', icone: nonRetenue ? 'ri-close-circle-line' : 'ri-user-star-line' },
    { libelle: status === 'annulee' ? 'Annulée' : 'Mission terminée', icone: status === 'annulee' ? 'ri-arrow-go-back-line' : 'ri-flag-2-line' },
  ];
  // Dernière étape atteinte, et son état
  const position: Record<string, number> = { en_attente: 0, vue: 1, refusee: 2, cloturee: 2, retenue: 2, annulee: 3, terminee: 3 };
  const pos = position[status] ?? 0;
  const etatDernier = nonRetenue || status === 'annulee' ? 'refus' : status === 'en_attente' || status === 'vue' ? 'actuel' : 'fait';
  return etapes.map((e, i) => ({ ...e, etat: i < pos ? 'fait' : i === pos ? etatDernier : 'avenir' }));
}

/** Une candidature est "en cours" tant qu'aucune décision n'est prise. */
export const estEnCours = (status: string) => !['acceptee', 'refusee', 'annulee', 'retenue', 'terminee', 'cloturee'].includes(status);

/** Message d'erreur lisible à partir d'une réponse d'erreur de l'API Laravel. */
export function messageErreurApi(err: any, parDefaut = 'Une erreur est survenue.'): string {
  const corps = err?.error;
  const erreurs = corps?.errors ?? corps?.erreurs; // "erreurs" : routes du profil
  if (erreurs) {
    // Erreurs de validation (422) : on affiche la première
    const premiere = Object.values(erreurs as Record<string, string[]>)[0];
    if (premiere?.length) return premiere[0];
  }
  return corps?.message ?? corps?.error ?? parDefaut;
}
