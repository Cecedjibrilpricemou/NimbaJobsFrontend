import { Component, inject, input } from '@angular/core';
import { LANGUES, LangueService } from './langue';
import { ThemeService } from './theme';
import { EconomieDonnees } from './economie';
import { TPipe } from './traduction';

/**
 * Point 12 — boutons « langue » et « clair / sombre » (et « économie de données », lot 10), placés dans les entêtes
 * (site public, connexion) et dans le menu des espaces.
 * fond : 'fonce' sur un fond de marque (forêt), 'clair' sur fond clair.
 */
@Component({
  selector: 'app-preferences-affichage',
  imports: [TPipe],
  template: `
    <div class="prefs" [class.sur-fonce]="fond() === 'fonce'">
      <button type="button" class="pref" (click)="langue.changer(autre.code)"
        [attr.aria-label]="'Changer de langue' | t" [title]="autre.libelle" [attr.lang]="autre.code">
        <i class="ri-translate-2" aria-hidden="true"></i><span>{{ autre.court }}</span>
      </button>
      <button type="button" class="pref" (click)="theme.basculer()" [attr.aria-pressed]="theme.sombre()"
        [attr.aria-label]="(theme.sombre() ? 'Passer en mode clair' : 'Passer en mode sombre') | t"
        [title]="(theme.sombre() ? 'Passer en mode clair' : 'Passer en mode sombre') | t">
        <i [class]="theme.sombre() ? 'ri-sun-line' : 'ri-moon-line'" aria-hidden="true"></i>
      </button>
      <!-- Lot 10 : économie de données (pas de photos, caméra coupée au départ en visio) -->
      <button type="button" class="pref" [class.actif]="economie.actif()" (click)="economie.basculer()" [attr.aria-pressed]="economie.actif()"
        [attr.aria-label]="'Économiser les données' | t" [title]="(economie.actif() ? 'Économie de données activée' : 'Économiser les données') | t"
        data-test="economie-donnees">
        <i class="ri-signal-wifi-1-line" aria-hidden="true"></i>
      </button>
    </div>
  `,
  styles: `
    .prefs { display: inline-flex; gap: .35rem; align-items: center; }
    .pref { display: inline-flex; align-items: center; gap: .25rem; height: 34px; min-width: 34px; padding: 0 .55rem;
            border-radius: 9px; border: 1px solid var(--gs-bordure); background: transparent; color: var(--gs-texte);
            font-size: .82rem; font-weight: 700; line-height: 1; cursor: pointer; }
    .pref i { font-size: 1rem; }
    .pref:hover { border-color: var(--gs-texte); }
    .pref.actif { border-color: var(--nj-or); background: var(--nj-or); color: var(--nj-sur-or); }
    .pref:focus-visible { outline: 3px solid var(--nj-lien); outline-offset: 2px; }
    .sur-fonce .pref { color: var(--nj-sur-marque); border-color: rgba(243, 246, 242, .3); }
    .sur-fonce .pref:hover { border-color: var(--nj-or); }
  `,
})
export class PreferencesAffichage {
  readonly fond = input<'clair' | 'fonce'>('clair');
  readonly langue = inject(LangueService);
  readonly theme = inject(ThemeService);
  readonly economie = inject(EconomieDonnees);
  readonly autre = LANGUES.find((l) => l.code !== this.langue.courante)!;
}
