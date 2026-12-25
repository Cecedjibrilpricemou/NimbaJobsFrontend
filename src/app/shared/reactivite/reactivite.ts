import { Component, computed, input } from '@angular/core';
import { TPipe } from '../preferences/traduction';

/**
 * Lot 2.2 premium — réactivité d'une entreprise, calculée par l'API sur 6 mois
 * (null sous 5 candidatures comptées : rien n'est affiché).
 */
export interface Reactivite {
  /** Part des candidatures qui ont reçu une vraie réponse (entretien ou décision), en % */
  taux: number;
  /** Délai moyen de la première réponse, en jours (null si aucune réponse) */
  delai_jours: number | null;
  candidatures: number;
  /** « Répond à ses candidats » : au moins 80 % et 10 jours au plus */
  badge: boolean;
  /** Moins de 50 % de réponses (filtre du back-office) */
  ne_repond_pas: boolean;
}

/** Phrase et valeurs à traduire : « Répond à 92 % des candidatures, en 4 jours en moyenne » */
export function phraseReactivite(r: Reactivite): { texte: string; valeurs: Record<string, number> } {
  const valeurs = { taux: r.taux, jours: Math.round(r.delai_jours ?? 0) };
  if (r.delai_jours === null) return { texte: 'Répond à {taux} % des candidatures', valeurs };
  if (r.delai_jours < 1) return { texte: 'Répond à {taux} % des candidatures, en moins d\'un jour en moyenne', valeurs };
  if (valeurs.jours === 1) return { texte: 'Répond à {taux} % des candidatures, en 1 jour en moyenne', valeurs };
  return { texte: 'Répond à {taux} % des candidatures, en {jours} jours en moyenne', valeurs };
}

/** Badge « Répond à ses candidats » et phrase de réactivité (page entreprise, page d'offre) */
@Component({
  selector: 'app-reactivite',
  imports: [TPipe],
  template: `
    @if (reactivite(); as r) {
    <div class="reactivite" [class.compacte]="compacte()">
      @if (r.badge) {
      <span class="badge-reactivite"><i class="ri-chat-check-line" aria-hidden="true"></i> {{ 'Répond à ses candidats' | t }}</span>
      }
      <span class="phrase-reactivite">
        @if (!r.badge) { <i class="ri-chat-3-line" aria-hidden="true"></i> }
        {{ phrase()!.texte | t: phrase()!.valeurs }}
      </span>
    </div>
    }
  `,
})
export class ReactiviteEntreprise {
  readonly reactivite = input<Reactivite | null | undefined>(null);
  /** Dans une carte étroite : badge et phrase l'un sous l'autre, en petit */
  readonly compacte = input(false);
  readonly phrase = computed(() => {
    const r = this.reactivite();
    return r ? phraseReactivite(r) : null;
  });
}
