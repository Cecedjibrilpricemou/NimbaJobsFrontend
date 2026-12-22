import { inject, Pipe, PipeTransform } from '@angular/core';
import { Traduction } from './preferences/traduction';

/**
 * Offres panafricaines : mode de travail, devise selon le pays, affichage du
 * lieu et de la rémunération. Mêmes valeurs que Offre::MODES / DEVISES (API).
 */
export type ModeTravail = 'sur_site' | 'hybride' | 'teletravail';

export const MODES_TRAVAIL: { valeur: ModeTravail; libelle: string; icone: string }[] = [
  { valeur: 'sur_site', libelle: 'Sur site', icone: 'ri-building-line' },
  { valeur: 'hybride', libelle: 'Hybride', icone: 'ri-git-merge-line' },
  { valeur: 'teletravail', libelle: 'Télétravail', icone: 'ri-home-wifi-line' },
];

export function infoMode(mode?: string | null) {
  return MODES_TRAVAIL.find((m) => m.valeur === mode) ?? MODES_TRAVAIL[0];
}

/** Devise proposée par défaut selon le pays de l'offre */
export const DEVISE_PAR_PAYS: Record<string, string> = {
  'Bénin': 'XOF', 'Burkina Faso': 'XOF', "Côte d'Ivoire": 'XOF', 'Guinée-Bissau': 'XOF', 'Mali': 'XOF', 'Niger': 'XOF',
  'Sénégal': 'XOF', 'Togo': 'XOF',
  'Cameroun': 'XAF', 'Congo': 'XAF', 'Gabon': 'XAF', 'Guinée équatoriale': 'XAF', 'République centrafricaine': 'XAF', 'Tchad': 'XAF',
  'Guinée': 'GNF', 'Nigeria': 'NGN', 'Ghana': 'GHS', 'Kenya': 'KES', 'Maroc': 'MAD', 'Algérie': 'DZD', 'Tunisie': 'TND',
  'Égypte': 'EGP', 'Afrique du Sud': 'ZAR', 'RD Congo': 'CDF', 'Rwanda': 'RWF', 'Ouganda': 'UGX', 'Tanzanie': 'TZS',
  'Éthiopie': 'ETB', 'Madagascar': 'MGA', 'Mauritanie': 'MRU', 'Sierra Leone': 'SLE', 'Libéria': 'LRD', 'Gambie': 'GMD',
  'Cabo Verde': 'CVE', 'Burundi': 'BIF', 'Djibouti': 'DJF', 'Érythrée': 'ERN', 'Eswatini': 'SZL', 'Lesotho': 'LSL',
  'Namibie': 'NAD', 'Botswana': 'BWP', 'Malawi': 'MWK', 'Mozambique': 'MZN', 'Zambie': 'ZMW', 'Angola': 'AOA',
  'Comores': 'KMF', 'Maurice': 'MUR', 'Seychelles': 'SCR', 'Soudan': 'SDG', 'Soudan du Sud': 'SSP', 'Somalie': 'SOS',
  'Libye': 'LYD', 'Sao Tomé-et-Principe': 'STN', 'Zimbabwe': 'USD', 'Autre pays': 'USD',
};

/** Devises proposées dans le formulaire (les plus courantes d'abord) */
export const DEVISES = [
  'XOF', 'XAF', 'GNF', 'NGN', 'GHS', 'KES', 'MAD', 'DZD', 'TND', 'EGP', 'ZAR', 'CDF', 'RWF', 'UGX', 'TZS', 'ETB', 'MGA', 'MRU',
  'SLE', 'LRD', 'GMD', 'CVE', 'BIF', 'DJF', 'ERN', 'SZL', 'LSL', 'NAD', 'BWP', 'MWK', 'MZN', 'ZMW', 'AOA', 'KMF', 'MUR', 'SCR',
  'SDG', 'SSP', 'SOS', 'LYD', 'STN', 'EUR', 'USD',
];

/** Noms lisibles des devises les plus utilisées (sinon : le code) */
const NOMS_DEVISES: Record<string, string> = { XOF: 'FCFA', XAF: 'FCFA' };

export function libelleDevise(devise?: string | null): string {
  return NOMS_DEVISES[devise ?? ''] ?? devise ?? '';
}

/** "Plateau, Sénégal", "Télétravail · Sénégal", "Hybride · Dakar, Sénégal" */
export function lieuOffre(o: { location?: string | null; pays?: string | null; mode_travail?: string | null; quartier?: string | null }): string {
  // Lot A3.2 : un petit boulot précise le quartier (« Kaloum, Conakry, Guinée »)
  const lieu = [o.quartier, o.location, o.pays].filter(Boolean).join(', ');
  if (o.mode_travail === 'teletravail') return o.pays ? `Télétravail · ${o.pays}` : 'Télétravail';
  if (o.mode_travail === 'hybride') return lieu ? `Hybride · ${lieu}` : 'Hybride';
  return lieu;
}

/** Montant avec séparateurs français et devise : "250 000 FCFA" */
export function montant(valeur: number | string | null | undefined, devise?: string | null): string {
  if (valeur === null || valeur === undefined || valeur === '') return '';
  const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(valeur));
  return `${nombre} ${libelleDevise(devise ?? 'GNF')}`.trim();
}


/** {{ offre | lieuOffre }} -> "Plateau, Sénégal", "Télétravail · Sénégal"… */
@Pipe({ name: 'lieuOffre' })
export class LieuOffrePipe implements PipeTransform {
  transform(o: Parameters<typeof lieuOffre>[0] | null | undefined): string {
    return o ? lieuOffre(o) : '';
  }
}

/** Lot Confiance : rémunération affichée (mêmes valeurs que Offre::REMUNERATIONS / PERIODES) */
export type Remuneration = 'montant' | 'a_negocier' | 'non_remunere';
export type PeriodeSalaire = 'mois' | 'jour' | 'mission' | 'heure';

export const PERIODES_SALAIRE: { valeur: PeriodeSalaire; libelle: string }[] = [
  { valeur: 'mois', libelle: 'par mois' },
  { valeur: 'jour', libelle: 'par jour' },
  { valeur: 'mission', libelle: 'par mission' },
];

/** Lot A3.2 : période du montant d'un petit boulot (Offre::PERIODES_PETIT_BOULOT) */
export const PERIODES_PETIT_BOULOT: { valeur: PeriodeSalaire; libelle: string }[] = [
  { valeur: 'heure', libelle: 'par heure' },
  { valeur: 'jour', libelle: 'par jour' },
  { valeur: 'mission', libelle: 'pour la mission' },
];

export interface OffreRemuneree {
  type?: string | null;
  remuneration?: Remuneration | null;
  salaire?: number | string | null;
  salaire_max?: number | string | null;
  salaire_periode?: PeriodeSalaire | null;
  devise?: string | null;
}

/** Sans traduction : remplace seulement les {valeurs} dans le texte français */
function remplacer(texte: string, valeurs: Record<string, string> = {}): string {
  return Object.entries(valeurs).reduce((r, [cle, v]) => r.replaceAll(`{${cle}}`, v), texte);
}

/**
 * "2 500 000 à 3 500 000 GNF par mois", "À négocier", "Non rémunéré", "Non précisé".
 * Vide pour une bourse. Le texte est traduit par la fonction t fournie.
 */
export function remunerationOffre(o: OffreRemuneree, t: (texte: string, valeurs?: Record<string, string>) => string = remplacer): string {
  if (o.type === 'bourse') return '';
  if (o.remuneration === 'a_negocier') return t('À négocier');
  if (o.remuneration === 'non_remunere') return t('Non rémunéré');
  if (o.salaire === null || o.salaire === undefined || o.salaire === '') return t('Non précisé');

  const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  const min = Number(o.salaire);
  const max = o.salaire_max === null || o.salaire_max === undefined || o.salaire_max === '' ? null : Number(o.salaire_max);
  const devise = libelleDevise(o.devise ?? 'GNF');
  const somme = max !== null && max > min
    ? t('{min} à {max} {devise}', { min: nombre.format(min), max: nombre.format(max), devise })
    : `${nombre.format(min)} ${devise}`;
  const periode = (o.type === 'petit_boulot' ? PERIODES_PETIT_BOULOT : [...PERIODES_SALAIRE, ...PERIODES_PETIT_BOULOT])
    .find((p) => p.valeur === o.salaire_periode);

  return periode ? `${somme} ${t(periode.libelle)}` : somme;
}

/** {{ offre | remuneration }} -> "2 500 000 à 3 500 000 GNF par mois", "À négocier"… */
@Pipe({ name: 'remuneration' })
export class RemunerationPipe implements PipeTransform {
  private traduction = inject(Traduction);
  transform(o: OffreRemuneree | null | undefined): string {
    return o ? remunerationOffre(o, (texte, valeurs) => this.traduction.t(texte, valeurs)) : '';
  }
}

/** {{ offre.salaire | montant: offre.devise }} -> "250 000 FCFA" */
@Pipe({ name: 'montant' })
export class MontantPipe implements PipeTransform {
  transform(valeur: number | string | null | undefined, devise?: string | null): string {
    return montant(valeur, devise);
  }
}
