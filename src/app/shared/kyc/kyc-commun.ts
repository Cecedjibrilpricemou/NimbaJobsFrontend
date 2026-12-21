import { StatutDossier } from '../../models/kyc/kyc-model';

/** Étapes affichées en haut du dossier (entreprise et back-office). */
export const ETAPES_DOSSIER = ['Compte créé', 'Pièces déposées', 'Examen', 'Validée'];

/** Index de l'étape en cours selon le statut. */
export function etapeDuStatut(statut: StatutDossier): number {
  return { brouillon: 1, a_completer: 1, annuler: 1, en_cours: 2, valider: 4, bloque: 4 }[statut] ?? 1;
}

/** Ouvre un fichier reçu de l'API (aperçu dans un nouvel onglet). */
export function ouvrirFichier(fichier: Blob): void {
  const url = URL.createObjectURL(fichier);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
