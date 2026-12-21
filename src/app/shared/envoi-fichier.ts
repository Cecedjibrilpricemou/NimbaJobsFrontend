import { HttpEvent, HttpEventType } from '@angular/common/http';

/**
 * Envoi rapide des fichiers sur une connexion mobile lente.
 *
 * Une photo de document prise au téléphone pèse souvent 3 à 5 Mo : elle est
 * réduite dans le navigateur avant l'envoi (côté le plus long : 2000 pixels,
 * JPEG de bonne qualité), ce qui la ramène à quelques centaines de Ko tout en
 * restant lisible. Les PDF ne sont jamais modifiés.
 */
export const TYPES_PIECES = ['application/pdf', 'image/jpeg', 'image/png'];
export const TAILLE_MAX_PIECE = 5 * 1024 * 1024;

export async function reduirePhoto(fichier: File, cote = 2000, qualite = 0.82, seuil = 400 * 1024): Promise<File> {
  if (!['image/jpeg', 'image/png'].includes(fichier.type) || fichier.size <= seuil) return fichier;
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return fichier;
  try {
    // Respecte l'orientation de la photo (téléphone tenu en hauteur)
    const image = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
    const echelle = Math.min(1, cote / Math.max(image.width, image.height));
    const largeur = Math.round(image.width * echelle);
    const hauteur = Math.round(image.height * echelle);
    const toile = document.createElement('canvas');
    toile.width = largeur;
    toile.height = hauteur;
    const contexte = toile.getContext('2d');
    if (!contexte) return fichier;
    contexte.fillStyle = '#ffffff'; // fond blanc pour les PNG transparents
    contexte.fillRect(0, 0, largeur, hauteur);
    contexte.drawImage(image, 0, 0, largeur, hauteur);
    image.close();
    const blob = await new Promise<Blob | null>((ok) => toile.toBlob(ok, 'image/jpeg', qualite));
    if (!blob || blob.size >= fichier.size) return fichier;
    const nom = fichier.name.replace(/\.(png|jpe?g)$/i, '') + '.jpg';
    return new File([blob], nom, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return fichier; // navigateur ancien ou image illisible : envoi tel quel
  }
}

/** Contrôle avant envoi : message d'erreur, ou null si le fichier est accepté. */
export function erreurPiece(fichier: File): string | null {
  if (!TYPES_PIECES.includes(fichier.type)) return 'Format non accepté : PDF, JPG ou PNG uniquement.';
  if (fichier.size > TAILLE_MAX_PIECE) return 'Le fichier ne doit pas dépasser 5 Mo.';
  return null;
}

/** Pourcentage envoyé (barre de progression), ou null si l'événement n'en donne pas. */
export function pourcentageEnvoi(evenement: HttpEvent<unknown>): number | null {
  if (evenement.type !== HttpEventType.UploadProgress || !evenement.total) return null;
  return Math.min(100, Math.round((100 * evenement.loaded) / evenement.total));
}
