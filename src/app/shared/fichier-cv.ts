/**
 * Règles du CV, mêmes que l'API : PDF, 2 Mo maximum.
 * Partagées par le profil (CV enregistré) et le formulaire de candidature.
 */
export const CV_TAILLE_MAX = 2 * 1024 * 1024;

/** Renvoie un message d'erreur, ou null si le fichier est valable. */
export function erreurFichierCv(fichier: File): string | null {
  const estPdf = fichier.type === 'application/pdf' || fichier.name.toLowerCase().endsWith('.pdf');
  if (!estPdf) return 'Le CV doit être un fichier PDF.';
  if (fichier.size > CV_TAILLE_MAX) return 'Le CV ne doit pas dépasser 2 Mo.';
  return null;
}

/** Lettre de motivation jointe : mêmes règles que le CV (PDF, 2 Mo maximum). */
export function erreurFichierLettre(fichier: File): string | null {
  const estPdf = fichier.type === 'application/pdf' || fichier.name.toLowerCase().endsWith('.pdf');
  if (!estPdf) return 'La lettre de motivation doit être un fichier PDF.';
  if (fichier.size > CV_TAILLE_MAX) return 'La lettre de motivation ne doit pas dépasser 2 Mo.';
  return null;
}

export function tailleLisible(octets: number): string {
  if (octets < 1024) return '< 1 Ko';
  return octets < 1024 * 1024 ? `${Math.round(octets / 1024)} Ko` : `${(octets / 1024 / 1024).toFixed(1)} Mo`;
}
