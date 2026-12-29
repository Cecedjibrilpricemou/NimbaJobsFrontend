import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { RouterLink } from '@angular/router';
import { ParametresService } from '../../services/parametres/parametres-service';
import { OffresExternesAdmin } from './offres-externes-admin';

type Periode = '30' | '90' | '365' | 'tout';

interface Impact {
  periode: Periode;
  genere_le: string;
  chiffres: {
    candidats_inscrits: number; entreprises_validees: number; offres_publiees: number; candidatures: number;
    placements: number; taux_acceptation: number | null; delai_moyen_jours: number | null; dossiers_termines: number;
    satisfaction: number | null; avis_publies: number;
  };
  placements_par_nature: Record<string, number>;
  placements_par_pays: Record<string, number>;
  placements_par_filiere: Record<string, number>;
  placements_par_profil: Record<string, number>;
  placements_par_genre: Record<string, number>;
  offres_par_type: Record<string, number>;
  evolution: { mois: string; inscrits: number; candidatures: number; placements: number }[];
}

const LIBELLES: Record<string, string> = {
  stage: 'Stages', emploi: 'Emplois', mission: 'Missions freelance', alternance: 'Alternances', freelance: 'Freelance',
  etudiant: 'Étudiants', diplome: 'Jeunes diplômés', professionnel: 'Professionnels',
};

/**
 * Point 18 — tableau de bord d'impact : ce que la plateforme produit réellement
 * (placements, délai de recrutement, pays, filières, parité, satisfaction).
 * Agrégats calculés par l'API, sans aucune donnée nominative.
 */
@Component({
  selector: 'app-impact-admin',
  imports: [TPipe, DecimalPipe, DatePipe, RouterLink, OffresExternesAdmin],
  template: `
    <div class="d-flex flex-wrap align-items-end justify-content-between gap-2 mb-3">
      <div>
        <h2 class="gs-titre-page">{{ 'Impact de la plateforme' | t }}</h2>
        <p class="gs-sous-titre mb-0">{{ 'Ce que la plateforme produit : placements, délais, pays, filières, satisfaction.' | t }}</p>
      </div>
      <div class="periodes" role="group" [aria-label]="'Période' | t">
        @for (p of periodes; track p.valeur) {
          <button type="button" [class.actif]="periode() === p.valeur" [attr.aria-pressed]="periode() === p.valeur" (click)="charger(p.valeur)">{{ p.libelle | t }}</button>
        }
      </div>
    </div>

    <!-- Lot 12 : publication du rapport d'impact public (/impact) -->
    <div class="gs-carte p-3 mb-3 publication" data-test="publier-impact">
      <div class="form-check form-switch m-0">
        <input class="form-check-input" type="checkbox" role="switch" id="impact-public" [checked]="publie()" [disabled]="publication()"
          (change)="publier($any($event.target).checked, $any($event.target))">
        <label class="form-check-label fw-bold" for="impact-public">{{ 'Publier le rapport d\\'impact sur le site' | t }}</label>
      </div>
      <p class="petit mb-0">{{ 'Le rapport public montre des chiffres d\\'ensemble, sans les filières ni le genre en détail ; les petits groupes sont regroupés.' | t }}
        @if (publie()) { <a routerLink="/impact">{{ 'Voir la page publique' | t }}</a> }</p>
    </div>

    @if (chargement() && !impact()) {
      <div class="text-center py-5"><span class="spinner-border text-primary" role="status" [aria-label]="'Chargement' | t"></span></div>
    } @else if (impact(); as i) {
      <div class="tuiles mb-4" [class.estompe]="chargement()">
        <div class="tuile principale">
          <span class="valeur">{{ i.chiffres.placements | number }}</span>
          <span class="libelle">{{ 'candidats placés' | t }}</span>
          <small>{{ 'stages, emplois et missions conclus' | t }}</small>
        </div>
        <div class="tuile">
          <span class="valeur">{{ i.chiffres.delai_moyen_jours === null ? '—' : (i.chiffres.delai_moyen_jours | number: '1.0-1') + ' ' + ('j' | t) }}</span>
          <span class="libelle">{{ 'délai moyen de recrutement' | t }}</span>
          <small>{{ 'de la candidature à l\\'acceptation' | t }}</small>
        </div>
        <div class="tuile">
          <span class="valeur">{{ i.chiffres.taux_acceptation === null ? '—' : (i.chiffres.taux_acceptation | number: '1.0-1') + ' %' }}</span>
          <span class="libelle">{{ 'candidatures acceptées' | t }}</span>
          <small>{{ i.chiffres.candidatures | number }} {{ 'candidatures' | t }}</small>
        </div>
        <div class="tuile">
          <span class="valeur">{{ i.chiffres.satisfaction === null ? '—' : (i.chiffres.satisfaction | number: '1.1-1') + ' /5' }}</span>
          <span class="libelle">{{ 'satisfaction des candidats' | t }}</span>
          <small>{{ i.chiffres.avis_publies }} {{ 'avis publiés' | t }}</small>
        </div>
        <div class="tuile">
          <span class="valeur">{{ i.chiffres.candidats_inscrits | number }}</span>
          <span class="libelle">{{ 'candidats inscrits' | t }}</span>
        </div>
        <div class="tuile">
          <span class="valeur">{{ i.chiffres.entreprises_validees | number }}</span>
          <span class="libelle">{{ 'entreprises vérifiées' | t }}</span>
        </div>
        <div class="tuile">
          <span class="valeur">{{ i.chiffres.offres_publiees | number }}</span>
          <span class="libelle">{{ 'offres publiées' | t }}</span>
        </div>
        <div class="tuile">
          <span class="valeur">{{ i.chiffres.dossiers_termines | number }}</span>
          <span class="libelle">{{ 'attestations délivrées' | t }}</span>
        </div>
      </div>

      <section class="gs-carte p-3 p-md-4 mb-4" aria-labelledby="titre-evolution">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <h2 id="titre-evolution" class="h6 fw-semibold text-primary mb-0">{{ 'Évolution sur 12 mois' | t }}</h2>
          <ul class="legende">
            @for (s of series; track s.cle) { <li><span [style.background]="s.couleur"></span>{{ s.libelle | t }}</li> }
          </ul>
        </div>
        <svg class="graphe" [attr.viewBox]="'0 0 ' + L + ' ' + H" role="img" [aria-label]="'Inscriptions, candidatures et placements par mois' | t">
          @for (g of grille(); track g.y) {
            <line [attr.x1]="M" [attr.x2]="L - 8" [attr.y1]="g.y" [attr.y2]="g.y" class="grille" />
            <text [attr.x]="M - 6" [attr.y]="g.y + 4" text-anchor="end" class="axe">{{ g.valeur }}</text>
          }
          @for (s of series; track s.cle) {
            <polyline [attr.points]="points(s.cle)" fill="none" [style.stroke]="s.couleur" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
          }
          @for (m of i.evolution; track m.mois; let k = $index) {
            <text [attr.x]="x(k)" [attr.y]="H - 6" text-anchor="middle" class="axe">{{ moisCourt(m.mois) }}</text>
            <title>{{ m.mois }}</title>
          }
        </svg>
        <table class="visually-hidden">
          <caption>{{ 'Évolution mensuelle' | t }}</caption>
          <tr><th>{{ 'Mois' | t }}</th><th>{{ 'Inscriptions' | t }}</th><th>{{ 'Candidatures' | t }}</th><th>{{ 'Placements' | t }}</th></tr>
          @for (m of i.evolution; track m.mois) { <tr><td>{{ m.mois }}</td><td>{{ m.inscrits }}</td><td>{{ m.candidatures }}</td><td>{{ m.placements }}</td></tr> }
        </table>
      </section>

      <div class="row g-3">
        @for (bloc of blocs(); track bloc.titre) {
        <div class="col-md-6">
          <section class="gs-carte p-3 p-md-4 h-100">
            <h2 class="h6 fw-semibold text-primary mb-3">{{ bloc.titre | t }}</h2>
            @if (!bloc.lignes.length) {
              <p class="text-muted small mb-0">{{ 'Pas encore de données sur cette période.' | t }}</p>
            } @else {
              <ul class="barres">
                @for (l of bloc.lignes; track l.cle) {
                <li>
                  <span class="nom" [title]="l.cle">{{ l.libelle | t }}</span>
                  <span class="barre" aria-hidden="true"><span [style.width.%]="l.part"></span></span>
                  <strong>{{ l.total }}</strong>
                </li>
                }
              </ul>
            }
          </section>
        </div>
        }
      </div>
      <p class="text-muted small mt-3 mb-0">{{ 'Calculé le' | t }} {{ i.genere_le | date: 'd MMM yyyy à HH:mm' }} (mis à jour toutes les 10 minutes). Un placement = un dossier de stage, d'emploi ou de mission ouvert et non annulé.</p>
    }

    <app-offres-externes-admin [periode]="periode()" />
  `,
  styles: `
    .publication .form-check { display: flex; align-items: center; gap: .7rem; padding-left: 0; }
    .publication .form-check-input { flex-shrink: 0; width: 2.6rem; height: 1.35rem; margin: 0; float: none; cursor: pointer; }
    .publication .petit { font-size: .86rem; color: var(--nj-encre-douce); margin-top: .4rem; }
    /* Couleurs des courbes : vérifiées (daltonisme, contraste) pour chaque thème */
    :host { --serie-inscrits: #1878a3; --serie-candidatures: #a8431c; --serie-placements: #b88a00; }
    :host-context([data-theme="sombre"]) { --serie-inscrits: #3d9fd0; --serie-candidatures: #e8687a; --serie-placements: #b39700; }
    .periodes { display: inline-flex; border: 1px solid var(--nj-bordure); border-radius: 50rem; overflow: hidden; background: var(--nj-surface); }
    .periodes button { border: 0; background: transparent; color: var(--nj-encre); padding: .4rem .9rem; font-size: .9rem; }
    .periodes button.actif { background: var(--nj-encre); color: var(--nj-fond); font-weight: 700; }
    .tuiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: .75rem; transition: opacity .2s; }
    .tuiles.estompe { opacity: .5; }
    .tuile { display: flex; flex-direction: column; padding: 1rem 1.1rem; border: 1px solid var(--nj-bordure); border-radius: 16px; background: var(--nj-surface); }
    .tuile .valeur { font-family: var(--nj-police-titre); font-size: 1.8rem; font-weight: 700; color: var(--nj-encre); line-height: 1.1; }
    .tuile .libelle { font-weight: 700; color: var(--nj-encre); margin-top: .2rem; }
    .tuile small { color: var(--nj-encre-douce); }
    /* Le chiffre qui compte : placements, en or sur forêt */
    .tuile.principale { background: #12352b; border-color: #12352b; grid-column: span 2; }
    .tuile.principale .valeur { color: var(--nj-or); font-size: 2.6rem; }
    .tuile.principale .libelle { color: var(--nj-sur-marque); }
    .tuile.principale small { color: var(--nj-sur-marque-doux); }
    @media (max-width: 575.98px) { .tuile.principale { grid-column: auto; } }
    .graphe { width: 100%; height: auto; display: block; }
    .graphe .grille { stroke: var(--nj-bordure); stroke-width: 1; }
    .graphe .axe { fill: var(--nj-encre-douce); font-size: 11px; }
    .legende { list-style: none; display: flex; flex-wrap: wrap; gap: .3rem 1rem; padding: 0; margin: 0; font-size: .88rem; color: var(--nj-encre-douce); }
    .legende span { display: inline-block; width: 12px; height: 3px; border-radius: 2px; margin-right: .35rem; vertical-align: middle; }
    .barres { list-style: none; padding: 0; margin: 0; display: grid; gap: .5rem; }
    .barres li { display: grid; grid-template-columns: minmax(90px, 40%) 1fr 2.5rem; gap: .6rem; align-items: center; font-size: .92rem; }
    .barres .nom { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .barres strong { text-align: right; color: var(--nj-encre); }
    .barre { height: 9px; border-radius: 99px; background: var(--nj-surface-douce); overflow: hidden; }
    .barre span { display: block; height: 100%; border-radius: 99px; background: var(--nj-lien); }
  `,
})
export class ImpactAdmin implements OnInit {
  private http = inject(HttpClient);
  private notifications = inject(NotificationService);
  private parametres = inject(ParametresService);
  readonly publie = computed(() => !!this.parametres.p().impact_public);
  readonly publication = signal(false);

  publier(valeur: boolean, champ: HTMLInputElement): void {
    this.publication.set(true);
    this.parametres.enregistrer({ impact_public: valeur }).subscribe({
      next: () => { this.publication.set(false); this.notifications.succes(valeur ? 'Le rapport d\'impact est publié.' : 'Le rapport d\'impact n\'est plus publié.'); },
      error: (e) => { this.publication.set(false); champ.checked = !valeur; this.notifications.erreur(messageErreurApi(e, 'Le réglage n\'a pas pu être enregistré.')); },
    });
  }
  private readonly locale = inject(LOCALE_ID);

  readonly periodes: { valeur: Periode; libelle: string }[] = [
    { valeur: '30', libelle: '30 jours' }, { valeur: '90', libelle: '3 mois' },
    { valeur: '365', libelle: '12 mois' }, { valeur: 'tout', libelle: 'Depuis le début' },
  ];
  readonly series = [
    { cle: 'inscrits' as const, libelle: 'Inscriptions de candidats', couleur: 'var(--serie-inscrits)' },
    { cle: 'candidatures' as const, libelle: 'Candidatures', couleur: 'var(--serie-candidatures)' },
    { cle: 'placements' as const, libelle: 'Placements', couleur: 'var(--serie-placements)' },
  ];
  readonly periode = signal<Periode>('365');
  readonly impact = signal<Impact | null>(null);
  readonly chargement = signal(true);

  // Graphe : dimensions dans le repère du viewBox
  readonly L = 720;
  readonly H = 220;
  readonly M = 34;
  private readonly haut = 12;
  private readonly bas = 26;

  private readonly maximum = computed(() => {
    const m = Math.max(1, ...(this.impact()?.evolution ?? []).flatMap((x) => [x.inscrits, x.candidatures, x.placements]));
    const pas = Math.pow(10, Math.floor(Math.log10(m)));
    return Math.ceil(m / pas) * pas;
  });

  readonly grille = computed(() => [0, 0.5, 1].map((f) => ({ valeur: Math.round(this.maximum() * f), y: this.y(this.maximum() * f) })));

  readonly blocs = computed(() => {
    const i = this.impact();
    if (!i) return [];
    const lignes = (donnees: Record<string, number>) => {
      const entrees = Object.entries(donnees ?? {}).map(([cle, total]) => ({ cle, total: Number(total) })).sort((a, b) => b.total - a.total);
      const max = Math.max(1, ...entrees.map((e) => e.total));
      return entrees.map((e) => ({ ...e, libelle: LIBELLES[e.cle] ?? e.cle, part: (e.total / max) * 100 }));
    };
    return [
      { titre: 'Placements par pays', lignes: lignes(i.placements_par_pays) },
      { titre: 'Placements par filière', lignes: lignes(i.placements_par_filiere) },
      { titre: 'Placements par nature', lignes: lignes(i.placements_par_nature) },
      { titre: 'Placements par profil', lignes: lignes(i.placements_par_profil) },
      { titre: 'Placements par genre', lignes: lignes(i.placements_par_genre) },
      { titre: 'Offres publiées par type', lignes: lignes(i.offres_par_type) },
    ];
  });

  ngOnInit(): void {
    this.charger('365');
  }

  charger(periode: Periode): void {
    this.periode.set(periode);
    this.chargement.set(true);
    this.http.get<Impact>(`${environment.API_BASE}/admin/impact`, { params: { periode } }).subscribe({
      next: (r) => { this.impact.set(r); this.chargement.set(false); },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'Les statistiques n’ont pas pu être calculées.')); },
    });
  }

  x(k: number): number {
    const n = Math.max(1, (this.impact()?.evolution.length ?? 12) - 1);
    return this.M + 10 + (k * (this.L - this.M - 28)) / n;
  }

  y(v: number): number {
    return this.haut + (1 - v / this.maximum()) * (this.H - this.haut - this.bas);
  }

  points(cle: 'inscrits' | 'candidatures' | 'placements'): string {
    return (this.impact()?.evolution ?? []).map((m, k) => `${this.x(k)},${this.y(m[cle])}`).join(' ');
  }

  moisCourt(mois: string): string {
    const [a, m] = mois.split('-').map(Number);
    return new Date(a, m - 1, 1).toLocaleDateString(this.locale, { month: 'short' }).replace('.', '');
  }
}
