import { Component, computed, input, model, signal } from '@angular/core';
import { TPipe } from '../preferences/traduction';

let compteur = 0;

/**
 * Lot 7.1 — compétences confirmées à la clôture (facultatif).
 *  <app-choix-competences [proposees]="d.competences_proposees" [max]="5" [(valeur)]="competences" />
 * Cases à cocher (compétences du profil) + une compétence libre de 40 caractères au plus.
 */
@Component({
  selector: 'app-choix-competences',
  imports: [TPipe],
  template: `
    <fieldset class="choix-competences">
      <legend>{{ 'Compétences confirmées' | t }} <span class="facultatif">{{ '(facultatif, {n} au plus)' | t: { n: max() } }}</span></legend>
      <p class="aide">{{ 'Elles apparaîtront dans son profil avec le badge « Vérifié par NimbaJobs ».' | t }}</p>
      @if (proposees().length) {
        <div class="gs-choix mb-2">
          @for (c of proposees(); track c; let i = $index) {
            <input type="checkbox" [id]="id + '-' + i" [checked]="cochees().includes(c)"
              [disabled]="pleine() && !cochees().includes(c)" (change)="basculer(c)">
            <label [for]="id + '-' + i">{{ c }}</label>
          }
        </div>
      }
      <label class="form-label small" [for]="id + '-libre'">{{ 'Autre compétence' | t }}</label>
      <input type="text" class="form-control libre" [id]="id + '-libre'" maxlength="40" [value]="libre()"
        [disabled]="pleine() && !libre().trim()" [placeholder]="'Ex : Soudure, Accueil client' | t" (input)="saisir($any($event.target).value)">
    </fieldset>
  `,
  styles: `
    :host { display: block; }
    .choix-competences { border: 0; padding: 0; margin: 0 0 .8rem; }
    legend { font-size: .92rem; font-weight: 500; color: var(--nj-encre); margin-bottom: .35rem; float: none; }
    .facultatif { font-weight: 400; color: var(--nj-encre-douce); }
    .aide { font-size: .85rem; color: var(--nj-encre-douce); margin-bottom: .5rem; }
    .gs-choix input:disabled + label { opacity: .45; cursor: not-allowed; }
    .libre { max-width: 320px; }
  `,
})
export class ChoixCompetences {
  readonly proposees = input<string[]>([]);
  readonly max = input(5);
  readonly valeur = model<string[]>([]);

  readonly cochees = signal<string[]>([]);
  readonly libre = signal('');
  readonly id = `competences-${++compteur}`;
  readonly pleine = computed(() => this.cochees().length + (this.libre().trim() ? 1 : 0) >= this.max());

  basculer(c: string): void {
    this.cochees.update((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]));
    this.publier();
  }

  saisir(texte: string): void {
    this.libre.set(texte.slice(0, 40));
    this.publier();
  }

  private publier(): void {
    const vues = new Set<string>();
    const liste = [...this.cochees(), this.libre().replace(/\s+/g, ' ').trim()].filter((c) => {
      const cle = c.toLocaleLowerCase('fr');
      if (!c || vues.has(cle)) return false;
      vues.add(cle);
      return true;
    });
    this.valeur.set(liste.slice(0, this.max()));
  }
}
