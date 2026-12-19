import { Component, computed, input, model } from '@angular/core';
import { TPipe } from '../preferences/traduction';

/**
 * Point 15 — étoiles de 1 à 5.
 *  Lecture :  <app-etoiles [valeur]="4.3" />
 *  Saisie :   <app-etoiles [(valeur)]="note" [saisie]="true" libelle="Note globale" />
 * En saisie, ce sont de vrais boutons radio (clavier et lecteurs d'écran).
 */
@Component({
  selector: 'app-etoiles',
  imports: [TPipe],
  template: `
    @if (saisie()) {
      <div class="etoiles saisie" role="radiogroup" [attr.aria-label]="libelle() | t">
        @for (n of cinq; track n) {
          <button type="button" role="radio" [attr.aria-checked]="valeur() === n" [attr.aria-label]="n + ' / 5'"
            [class.pleine]="(valeur() ?? 0) >= n" (click)="valeur.set(n)">
            <i [class]="(valeur() ?? 0) >= n ? 'ri-star-fill' : 'ri-star-line'"></i>
          </button>
        }
      </div>
    } @else {
      <span class="etoiles" [attr.aria-label]="(valeur() ?? 0) + ' / 5'" role="img">
        @for (n of cinq; track n) {
          <i [class]="icone(n)" aria-hidden="true"></i>
        }
      </span>
    }
  `,
  styles: `
    :host { display: inline-flex; }
    .etoiles { display: inline-flex; gap: .1rem; color: var(--nj-or); line-height: 1; }
    .saisie button { border: 0; background: transparent; padding: .1rem; font-size: 1.6rem; color: var(--gs-bordure); cursor: pointer; line-height: 1; }
    .saisie button.pleine { color: var(--nj-or); }
    .saisie button:focus-visible { outline: 2px solid var(--gs-primaire-texte); border-radius: 6px; }
  `,
})
export class Etoiles {
  readonly valeur = model<number | null>(null);
  readonly saisie = input(false);
  readonly libelle = input('Note');
  readonly cinq = [1, 2, 3, 4, 5];

  private readonly v = computed(() => this.valeur() ?? 0);

  icone(n: number): string {
    const v = this.v();
    return v >= n ? 'ri-star-fill' : v >= n - 0.5 ? 'ri-star-half-fill' : 'ri-star-line';
  }
}
