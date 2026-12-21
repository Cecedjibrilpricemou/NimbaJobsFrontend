import { Component, DestroyRef, inject } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { EntetePublique } from '../../shared/entete-publique/entete-publique';
import { DossierEntreprise } from '../../Template/dossier-entreprise/dossier-entreprise';

/**
 * Lien personnel « Compléter mon dossier » reçu par email (valable 7 jours).
 * L'entreprise n'a pas encore accès à son espace : elle complète son dossier
 * ici sans se connecter. Le jeton est lu dans l'adresse par DossierEntreprise.
 */
@Component({
  selector: 'app-completer-dossier',
  imports: [EntetePublique, DossierEntreprise],
  template: `
    <div class="page-publique">
      <app-entete-publique />
      <main class="container py-4 py-md-5" style="max-width: 1100px">
        <app-dossier-entreprise />
      </main>
    </div>
  `,
})
export class CompleterDossier {
  constructor() {
    // Le lien est personnel : il ne doit ni être indexé ni partir vers d'autres sites
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    meta.updateTag({ name: 'referrer', content: 'no-referrer' });
    inject(DestroyRef).onDestroy(() => {
      meta.updateTag({ name: 'robots', content: 'index, follow' });
      meta.removeTag("name='referrer'");
    });
  }
}
