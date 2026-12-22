/**
 * Candidature par lien externe (lot 2) : certaines offres se postulent sur
 * le site de l'organisme, pas sur Nimba Jobs.
 */

/** Même règle que l'API : adresse complète en https uniquement. */
export const MOTIF_LIEN_HTTPS = /^https:\/\/[^\s/?#]+\.[^\s/?#]+(\/\S*)?$/i;

/** Lien sûr à afficher (https uniquement), sinon null. */
export function lienExterne(lien?: string | null): string | null {
  if (!lien) return null;
  try {
    return new URL(lien).protocol === 'https:' ? lien : null;
  } catch {
    return null;
  }
}

/** Nom de domaine montré au candidat avant de quitter le site (ex. « exemple.org »). */
export function domaineLien(lien?: string | null): string {
  const sur = lienExterne(lien);
  return sur ? new URL(sur).hostname.replace(/^www\./, '') : '';
}

/** L'offre se postule-t-elle ailleurs que sur Nimba Jobs ? */
export function postuleAilleurs(o?: { lien_candidature?: string | null; entreprise_id?: number | null; type?: string | null } | null): boolean {
  // Lot A3.2 : un petit boulot (même d'un particulier) se postule sur la plateforme
  if (o?.type === 'petit_boulot') return false;
  return !!o && (!!lienExterne(o.lien_candidature) || !o.entreprise_id);
}
