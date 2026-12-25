import { Component, computed, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi, infoStatut } from '../../shared/statut-candidature';
import { CvthequeService, StatistiquesOffre as Stats } from '../../services/cvtheque/cvtheque-service';

/**
 * Lot 11.1 : statistiques d'une offre (vues de la page publique, candidatures).
 * Gratuit : totaux ; avec un pass : les 30 derniers jours et l'effet de la mise à la une.
 */
@Component({
  selector: 'app-statistiques-offre',
  imports: [TPipe, RouterLink],
  template: `
    <a routerLink="/entreprisedashboard/offre" class="retour"><i class="ri-arrow-left-line" aria-hidden="true"></i>{{ 'Mes offres' | t }}</a>
    <h2 class="gs-titre-page">{{ 'Statistiques' | t }}</h2>
    @if (stats(); as s) {
      <p class="gs-sous-titre">{{ s.offre.titre }}</p>

      <div class="tuiles mb-3">
        <div class="gs-carte gs-stat"><span class="icone"><i class="ri-eye-line" aria-hidden="true"></i></span>
          <div><div class="valeur" data-test="stat-vues">{{ s.vues }}</div><div class="libelle">{{ 'Vues de la page' | t }}</div></div></div>
        <div class="gs-carte gs-stat"><span class="icone"><i class="ri-team-line" aria-hidden="true"></i></span>
          <div><div class="valeur">{{ s.candidatures }}</div><div class="libelle">{{ 'Candidatures' | t }}</div></div></div>
        <div class="gs-carte gs-stat"><span class="icone succes"><i class="ri-percent-line" aria-hidden="true"></i></span>
          <div><div class="valeur" data-test="stat-taux">{{ s.taux === null ? '—' : s.taux + ' %' }}</div>
            <div class="libelle">{{ (s.taux === null ? 'Taux calculé à partir de 20 vues' : 'Des visiteurs ont postulé') | t }}</div></div></div>
      </div>
      <p class="aide">{{ 'Une vue = une personne qui ouvre la page de l\\'offre, comptée une fois par jour. Les robots ne sont pas comptés.' | t }}
        @if (s.vues_depuis) { {{ 'Comptées depuis le {d}' | t: { d: date(s.vues_depuis) } }} }</p>

      @if (statuts().length) {
        <div class="gs-carte p-3 mb-3">
          <h3 class="titre-bloc">{{ 'Où en sont les candidatures' | t }}</h3>
          <ul class="statuts">
            @for (st of statuts(); track st.cle) {
              <li><span [class]="st.badge">{{ st.libelle | t }}</span><span class="nb">{{ st.nb }}</span></li>
            }
          </ul>
        </div>
      }

      @if (s.detail && s.jours) {
        <div class="gs-carte p-3 mb-3" data-test="courbe">
          <h3 class="titre-bloc">{{ 'Vues des 30 derniers jours' | t }}</h3>
          <div class="graphe" role="img" [attr.aria-label]="'Vues par jour sur 30 jours, total {n}' | t: { n: total30() }">
            @for (j of s.jours; track j.jour) {
              <div class="colonne" [title]="infoJour(j)">
                <span class="barre" [style.height.%]="hauteur(j.vues)"></span>
                @if (j.candidatures) { <span class="point" aria-hidden="true"></span> }
              </div>
            }
          </div>
          <div class="axe"><span>{{ date(s.jours[0].jour) }}</span><span>{{ 'Aujourd\\'hui' | t }}</span></div>
          <p class="legende"><span class="cle barre-cle"></span>{{ 'Vues' | t }} <span class="cle point-cle"></span>{{ 'Jour avec au moins une candidature' | t }}</p>
          <details>
            <summary>{{ 'Voir les chiffres jour par jour' | t }}</summary>
            <table class="table table-sm mt-2 mb-0">
              <thead><tr><th scope="col">{{ 'Jour' | t }}</th><th scope="col" class="text-end">{{ 'Vues' | t }}</th><th scope="col" class="text-end">{{ 'Candidatures' | t }}</th></tr></thead>
              <tbody>
                @for (j of joursInverses(); track j.jour) {
                  <tr><td>{{ date(j.jour) }}</td><td class="text-end">{{ j.vues }}</td><td class="text-end">{{ j.candidatures }}</td></tr>
                }
              </tbody>
            </table>
          </details>
        </div>
        @if (s.a_la_une; as u) {
          <div class="gs-carte p-3 mb-3" data-test="effet-une">
            <h3 class="titre-bloc">{{ 'Effet de la mise à la une' | t }}</h3>
            <p class="mb-1">{{ 'Vues par jour à la une : {a}. En dehors : {b}.' | t: { a: u.vues_jour_pendant ?? '—', b: u.vues_jour_hors ?? '—' } }}</p>
            <p class="aide mb-0">@for (p of u.periodes; track p.du) { {{ 'Du {du} au {au}' | t: { du: date(p.du), au: date(p.au) } }}@if (!$last) {, } }</p>
          </div>
        }
      } @else if (!s.detail) {
        <div class="gs-carte p-3 pass" data-test="pass-stats">
          <i class="ri-vip-crown-line" aria-hidden="true"></i>
          <div>
            <p class="fw-bold mb-1">{{ 'Suivez votre offre jour par jour' | t }}</p>
            <p class="mb-2">{{ 'Avec un Pass Pro ou Entreprise : la courbe des vues sur 30 jours et l\\'effet de la mise à la une.' | t }}</p>
            <a routerLink="/entreprisedashboard/abonnement">{{ 'Voir les formules' | t }}</a>
          </div>
        </div>
      }
    } @else if (chargement()) {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
    }
  `,
  styles: `
    .retour { display: inline-flex; align-items: center; gap: .3rem; color: var(--nj-lien); margin-bottom: .6rem; text-decoration: none; font-weight: 600; }
    .tuiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: .7rem; }
    .aide { font-size: .88rem; color: var(--nj-encre-douce); }
    .titre-bloc { font-family: var(--nj-police-titre); font-size: 1.05rem; font-weight: 700; margin: 0 0 .7rem; }
    .statuts { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: .5rem 1.2rem; }
    .statuts li { display: inline-flex; align-items: center; gap: .45rem; }
    .statuts .nb { font-weight: 700; font-variant-numeric: tabular-nums; }
    .graphe { display: grid; grid-template-columns: repeat(30, 1fr); gap: 2px; align-items: end; height: 160px; border-bottom: 1px solid var(--nj-bordure); }
    .colonne { position: relative; height: 100%; display: flex; align-items: flex-end; justify-content: center; }
    .barre { display: block; width: 100%; min-height: 2px; border-radius: 4px 4px 0 0; background: var(--nj-marque); }
    .colonne:hover .barre { background: var(--nj-lien); }
    .point { position: absolute; bottom: -12px; width: 7px; height: 7px; border-radius: 50%; background: var(--nj-or); }
    .axe { display: flex; justify-content: space-between; font-size: .8rem; color: var(--nj-encre-douce); margin-top: 16px; }
    .legende { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; font-size: .85rem; color: var(--nj-encre-douce); margin: .5rem 0; }
    .cle { display: inline-block; width: 12px; height: 12px; }
    .barre-cle { background: var(--nj-marque); border-radius: 3px; }
    .point-cle { background: var(--nj-or); border-radius: 50%; margin-left: .8rem; }
    details summary { cursor: pointer; color: var(--nj-lien); font-weight: 600; }
    .pass { display: flex; gap: .8rem; align-items: flex-start; }
    .pass > i { font-size: 1.5rem; color: var(--nj-or); }
    .pass a { color: var(--nj-lien); font-weight: 600; }
  `,
})
export class StatistiquesOffre implements OnInit {
  private route = inject(ActivatedRoute);
  private service = inject(CvthequeService);
  private notifications = inject(NotificationService);
  private readonly locale = inject(LOCALE_ID);

  readonly stats = signal<Stats | null>(null);
  readonly chargement = signal(true);

  readonly statuts = computed(() => Object.entries(this.stats()?.par_statut ?? {})
    .map(([cle, nb]) => ({ cle, nb, ...infoStatut(cle) })).sort((a, b) => b.nb - a.nb));
  readonly maxVues = computed(() => Math.max(1, ...(this.stats()?.jours ?? []).map((j) => j.vues)));
  readonly total30 = computed(() => (this.stats()?.jours ?? []).reduce((t, j) => t + j.vues, 0));
  readonly joursInverses = computed(() => [...(this.stats()?.jours ?? [])].reverse());

  ngOnInit(): void {
    this.service.statistiques(this.route.snapshot.paramMap.get('id')!).subscribe({
      next: (s) => { this.stats.set(s); this.chargement.set(false); },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'Impossible de charger les statistiques.')); },
    });
  }

  hauteur(vues: number): number {
    return Math.round((vues / this.maxVues()) * 100);
  }

  infoJour(j: { jour: string; vues: number; candidatures: number }): string {
    return `${this.date(j.jour)} : ${j.vues} vue(s), ${j.candidatures} candidature(s)`;
  }

  date(d: string): string {
    return formatDate(d, 'd MMM', this.locale);
  }
}
