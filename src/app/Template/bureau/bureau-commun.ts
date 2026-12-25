import { Component, inject, input, LOCALE_ID } from '@angular/core';
import { formatDate } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { DossierBureau, LIBELLES_STATUT_DOSSIER, StatutDossier } from '../../services/bureau/bureau-service';

/** Lot 8.1 : onglets du Bureau (Dossiers, Clients ; Corbeille au lot 8.2 ; Tâches et Modèles au lot 8.3 ; Équipe au lot 9) */
@Component({
  selector: 'app-onglets-bureau',
  imports: [TPipe, RouterLink, RouterLinkActive],
  template: `
    <nav class="onglets" [attr.aria-label]="'Bureau' | t">
      <a routerLink="/entreprisedashboard/bureau" routerLinkActive="actif" [routerLinkActiveOptions]="{ exact: true }"
        [class.actif]="dossiers()" ariaCurrentWhenActive="page"><i class="ri-folder-2-line" aria-hidden="true"></i>{{ 'Dossiers' | t }}</a>
      <a routerLink="/entreprisedashboard/bureau/taches" routerLinkActive="actif" ariaCurrentWhenActive="page"
        ><i class="ri-checkbox-circle-line" aria-hidden="true"></i>{{ 'Tâches' | t }}</a>
      <a routerLink="/entreprisedashboard/bureau/equipe" routerLinkActive="actif" ariaCurrentWhenActive="page"
        ><i class="ri-team-line" aria-hidden="true"></i>{{ 'Équipe' | t }}</a>
      <a routerLink="/entreprisedashboard/bureau/clients" routerLinkActive="actif" ariaCurrentWhenActive="page"
        ><i class="ri-contacts-book-2-line" aria-hidden="true"></i>{{ 'Clients' | t }}</a>
      <a routerLink="/entreprisedashboard/bureau/modeles" routerLinkActive="actif" ariaCurrentWhenActive="page"
        ><i class="ri-file-list-3-line" aria-hidden="true"></i>{{ 'Modèles' | t }}</a>
      <a routerLink="/entreprisedashboard/bureau/corbeille" routerLinkActive="actif" ariaCurrentWhenActive="page"
        ><i class="ri-delete-bin-line" aria-hidden="true"></i>{{ 'Corbeille' | t }}</a>
    </nav>
  `,
  styles: `
    .onglets { display: flex; gap: .3rem; overflow-x: auto; border-bottom: 1px solid var(--nj-bordure); margin-bottom: 1.2rem; }
    a { display: inline-flex; flex: 0 0 auto; white-space: nowrap; align-items: center; gap: .4rem; padding: .55rem .9rem; color: var(--nj-encre-douce); font-weight: 600;
        text-decoration: none; border-bottom: 3px solid transparent; margin-bottom: -1px; }
    a:hover { color: var(--nj-encre); }
    a.actif { color: var(--nj-encre); border-bottom-color: var(--nj-or); }
    @media (max-width: 575.98px) { a { padding: .5rem .5rem; font-size: .9rem; } a i { display: none; } }
  `,
})
export class OngletsBureau {
  /** true sur les pages de dossiers (l'onglet « Dossiers » couvre /bureau et /bureau/dossiers/:id) */
  readonly dossiers = input(false);
}

/** Lot 8.1 : statut d'un dossier */
@Component({
  selector: 'app-statut-dossier',
  imports: [TPipe],
  template: `<span class="statut" [class]="'statut ' + statut()">{{ libelle() | t }}</span>`,
  styles: `
    .statut { display: inline-block; font-size: .8rem; font-weight: 600; padding: .15rem .6rem; border-radius: 999px; white-space: nowrap; }
    .ouvert { background: var(--nj-info-fond); color: var(--nj-encre); }
    .en_attente { background: var(--nj-attente-fond); color: var(--nj-encre); }
    .termine { background: var(--nj-succes-fond); color: var(--nj-succes); }
    .archive { background: var(--nj-surface-douce); color: var(--nj-encre-douce); border: 1px solid var(--nj-bordure); }
  `,
})
export class StatutDossierBadge {
  readonly statut = input.required<StatutDossier>();
  libelle(): string {
    return LIBELLES_STATUT_DOSSIER[this.statut()];
  }
}

/** Lot 8.1 : liste de dossiers (page Dossiers et fiche client) */
@Component({
  selector: 'app-liste-dossiers',
  imports: [TPipe, RouterLink, StatutDossierBadge],
  template: `
    <ul class="dossiers">
      @for (d of dossiers(); track d.id) {
        <li data-test="dossier">
          <a class="titre" [routerLink]="['/entreprisedashboard/bureau/dossiers', d.id]"><span class="numero">#{{ d.numero }}</span> {{ d.titre }}</a>
          <app-statut-dossier [statut]="d.statut" />
          <p class="meta">
            @if (avecClient()) { <span><i class="ri-user-line" aria-hidden="true"></i>{{ d.client?.nom ?? ('Dossier interne' | t) }}</span> }
            @if (d.responsable) { <span [class.ancien]="!d.responsable.actif"><i class="ri-user-star-line" aria-hidden="true"></i>{{ d.responsable.nom | t }}</span> }
            @if (d.echeance) {
              <span [class.retard]="d.en_retard"><i class="ri-calendar-event-line" aria-hidden="true"></i>
                @if (d.en_retard) { {{ 'En retard :' | t }} } {{ date(d.echeance) }}</span>
            }
          </p>
        </li>
      }
    </ul>
  `,
  styles: `
    .dossiers { list-style: none; padding: 0; margin: 0; display: grid; gap: .5rem; }
    li { display: grid; grid-template-columns: 1fr auto; gap: .2rem .8rem; align-items: center; background: var(--nj-surface);
         border: 1px solid var(--nj-bordure); border-radius: 12px; padding: .75rem 1rem; }
    .titre { font-weight: 700; color: var(--nj-encre); text-decoration: none; min-width: 0; overflow-wrap: anywhere; }
    .titre:hover { color: var(--nj-lien); text-decoration: underline; }
    .numero { color: var(--nj-encre-douce); font-weight: 600; font-variant-numeric: tabular-nums; }
    .meta { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: .2rem 1.1rem; margin: 0; font-size: .88rem; color: var(--nj-encre-douce); }
    .meta span { display: inline-flex; align-items: center; gap: .3rem; }
    .meta .retard { color: var(--nj-danger); font-weight: 600; }
    .meta .ancien { font-style: italic; }
  `,
})
export class ListeDossiers {
  readonly dossiers = input.required<DossierBureau[]>();
  readonly avecClient = input(true);
  private readonly locale = inject(LOCALE_ID);

  date(d: string): string {
    return formatDate(d, 'd MMM y', this.locale);
  }
}
