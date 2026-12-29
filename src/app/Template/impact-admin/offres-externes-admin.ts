import { Component, effect, inject, input, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { TPipe } from '../../shared/preferences/traduction';
import { messageErreurApi } from '../../shared/statut-candidature';
import { OffresExternesService, PeriodeOffresExternes, StatistiquesOffresExternes } from '../../services/offres-externes/offres-externes-service';

/**
 * Offres où l'on postule sur le site de l'organisme : clics vers ce site,
 * comptes créés depuis ces offres, candidatures déclarées (« J'ai postulé »).
 * Des nombres seulement, pour la période choisie sur la page Impact.
 */
@Component({
  selector: 'app-offres-externes-admin',
  imports: [TPipe, DecimalPipe],
  template: `
    <section class="gs-carte p-3 p-md-4 mt-4" aria-labelledby="titre-offres-externes" data-test="offres-externes-admin">
      <h2 id="titre-offres-externes" class="h6 fw-semibold text-primary mb-1">{{ 'Offres sur le site de l\\'organisme' | t }}</h2>
      <p class="petit mb-3">{{ 'Combien de visiteurs partent vers le site de l\\'organisme, et combien créent un compte depuis ces offres.' | t }}</p>
      @if (erreur()) {
        <p class="text-danger small mb-0" role="alert">{{ erreur()! | t }}</p>
      } @else if (stats(); as s) {
        <div class="chiffres mb-3">
          <div><span class="valeur" data-test="externes-clics">{{ s.clics | number }}</span><span class="libelle">{{ 'clics vers le site de l\\'organisme' | t }}</span></div>
          <div><span class="valeur" data-test="externes-comptes">{{ s.comptes_crees | number }}</span><span class="libelle">{{ 'comptes créés depuis ces offres' | t }}</span></div>
          <div><span class="valeur" data-test="externes-declarees">{{ s.candidatures_declarees | number }}</span><span class="libelle">{{ 'candidatures indiquées par les candidats' | t }}</span></div>
        </div>
        @if (s.offres.length) {
          <div class="table-responsive">
            <table class="table table-sm align-middle mb-0">
              <caption class="visually-hidden">{{ 'Offres les plus cliquées' | t }}</caption>
              <thead><tr><th scope="col">{{ 'Offre' | t }}</th><th scope="col" class="text-end">{{ 'Clics' | t }}</th>
                <th scope="col" class="text-end">{{ 'Comptes créés' | t }}</th><th scope="col" class="text-end">{{ '« J\\'ai postulé »' | t }}</th></tr></thead>
              <tbody>
                @for (o of s.offres; track o.id) {
                  <tr data-test="offre-externe">
                    <td><span class="fw-semibold">{{ o.titre }}</span>@if (o.organisme) { <small class="d-block">{{ o.organisme }}</small> }</td>
                    <td class="text-end">{{ o.clics | number }}</td>
                    <td class="text-end">{{ o.comptes_crees | number }}</td>
                    <td class="text-end">{{ o.candidatures_declarees | number }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p class="text-muted small mb-0">{{ 'Pas encore de données sur cette période.' | t }}</p>
        }
      } @else {
        <div class="text-center py-3"><span class="spinner-border spinner-border-sm text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
      }
    </section>
  `,
  styles: `
    .petit { color: var(--nj-encre-douce); font-size: .9rem; }
    .chiffres { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: .8rem; }
    .chiffres > div { display: flex; flex-direction: column; padding: .8rem 1rem; border-radius: 12px; background: var(--nj-surface-douce); }
    .valeur { font-family: var(--nj-police-titre); font-size: 1.6rem; font-weight: 700; color: var(--nj-encre); line-height: 1.1; }
    .libelle { font-size: .87rem; color: var(--nj-encre-douce); }
    td small { color: var(--nj-encre-douce); }
  `,
})
export class OffresExternesAdmin {
  private service = inject(OffresExternesService);
  readonly periode = input<PeriodeOffresExternes>('365');
  readonly stats = signal<StatistiquesOffresExternes | null>(null);
  readonly erreur = signal<string | null>(null);

  constructor() {
    effect(() => {
      const periode = this.periode();
      this.erreur.set(null);
      this.service.statistiques(periode).subscribe({
        next: (s) => this.stats.set(s),
        error: (e) => this.erreur.set(messageErreurApi(e, 'Impossible de charger ces chiffres.')),
      });
    });
  }
}
