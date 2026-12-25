import { CandidatureModel, ModeEntretien } from '../models/candidature/candidature-model';

/**
 * Lot 6.2 : modes d'entretien (mêmes règles que l'API).
 * - sur place : adresse ;
 * - téléphone : numéro ;
 * - lien : réunion en ligne (Meet, Zoom, Teams, WhatsApp…), https obligatoire.
 */
export const MODES_ENTRETIEN: { valeur: ModeEntretien; libelle: string; icone: string }[] = [
  { valeur: 'sur_place', libelle: 'Sur place', icone: 'ri-map-pin-line' },
  { valeur: 'telephone', libelle: 'Par téléphone', icone: 'ri-phone-line' },
  { valeur: 'lien', libelle: 'En ligne', icone: 'ri-links-line' },
  // Lot 6.3 : visio sur NimbaJobs (rien à saisir)
  { valeur: 'visio', libelle: 'Visio NimbaJobs', icone: 'ri-vidicon-line' },
];

export const DUREES_ENTRETIEN = [30, 45, 60];

const MOTIF_TELEPHONE = /^\+?[0-9][0-9 ().-]{5,24}$/;

export function modeEntretien(c: Pick<CandidatureModel, 'mode_entretien'>): ModeEntretien {
  return c.mode_entretien ?? 'sur_place';
}

export function iconeEntretien(c: Pick<CandidatureModel, 'mode_entretien'>): string {
  return MODES_ENTRETIEN.find((m) => m.valeur === modeEntretien(c))!.icone;
}

/** Adresse, numéro ou lien : ce que la personne doit savoir pour venir */
export function ouEntretien(c: Pick<CandidatureModel, 'mode_entretien' | 'lieu_entretien' | 'lien_entretien'>): string {
  const mode = modeEntretien(c);
  if (mode === 'visio') return 'Visio NimbaJobs';
  return mode === 'lien' ? c.lien_entretien ?? '' : c.lieu_entretien ?? '';
}

/** Message d'erreur du champ selon le mode, ou null si la valeur est correcte */
export function erreurLieuEntretien(mode: ModeEntretien, valeur: string): string | null {
  if (mode === 'visio') return null;
  const v = valeur.trim();
  if (!v) return mode === 'lien' ? 'Indiquez le lien de la réunion.' : mode === 'telephone' ? 'Indiquez le numéro à appeler.' : 'Indiquez l\'adresse.';
  if (mode === 'telephone' && !MOTIF_TELEPHONE.test(v)) return 'Le numéro de téléphone n\'est pas valide.';
  if (mode === 'lien' && !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(v)) return 'Le lien doit commencer par https://';
  return null;
}
