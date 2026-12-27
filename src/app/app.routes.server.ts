import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Point 2 — seules les pages PUBLIQUES sont rendues par le serveur
 * (référencement Google, aperçus WhatsApp / LinkedIn / Facebook).
 * Les espaces connectés restent rendus dans le navigateur, comme avant.
 */
export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Server },
  { path: 'offres', renderMode: RenderMode.Server },
  { path: 'offres/:id', renderMode: RenderMode.Server },
  { path: 'entreprises/:id', renderMode: RenderMode.Server },
  { path: 'conditions', renderMode: RenderMode.Server },
  { path: 'confidentialite', renderMode: RenderMode.Server },
  { path: 'tarifs', renderMode: RenderMode.Server },
  // Lot 7.2 : aperçus de partage du passeport (la page reste non indexée)
  { path: 'passeport/:code', renderMode: RenderMode.Server },
  // Lot 12 : rapport d'impact public
  { path: 'impact', renderMode: RenderMode.Server },
  { path: '**', renderMode: RenderMode.Client },
];
