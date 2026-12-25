import { Component, input } from '@angular/core';
import { TPipe } from '../preferences/traduction';

/**
 * Lot 7.1 — compétences confirmées par une entreprise ou la personne qui a publié le petit boulot.
 *  <app-competences-confirmees [competences]="['Excel', 'Sage']" />
 */
@Component({
  selector: 'app-competences-confirmees',
  imports: [TPipe],
  template: `
    @if (competences().length) {
      <p class="titre"><i class="ri-shield-check-fill" aria-hidden="true"></i> {{ 'Compétences confirmées' | t }}</p>
      <ul class="puces" [attr.aria-label]="'Compétences confirmées' | t">
        @for (c of competences(); track c) { <li>{{ c }}</li> }
      </ul>
    }
  `,
  styles: `
    :host { display: block; margin-top: .6rem; }
    .titre { font-size: .88rem; font-weight: 600; color: var(--nj-succes); margin-bottom: .35rem; }
    .puces { display: flex; flex-wrap: wrap; gap: .35rem; list-style: none; padding: 0; margin: 0; }
    .puces li { font-size: .85rem; padding: .2rem .6rem; border-radius: 999px; background: var(--nj-succes-fond); color: var(--nj-encre); }
  `,
})
export class CompetencesConfirmees {
  readonly competences = input<string[]>([]);
}
