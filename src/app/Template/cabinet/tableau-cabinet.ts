import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { messageErreurApi } from '../../shared/statut-candidature';
import { CabinetService, TableauCabinet } from '../../services/cabinet/cabinet-service';

/**
 * Lot C4 « Cabinets » : tableau de bord du cabinet.
 * Ce qui demande une action d'abord : mandats en retard, accords attendus, personnes à rencontrer.
 */
@Component({
  selector: 'app-tableau-cabinet',
  imports: [TPipe, RouterLink, DatePipe],
  template: `
    <h2 class="gs-titre-page">{{ 'Tableau du cabinet' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Où en sont les mandats de vos clients, et ce qui attend une action.' | t }}</p>

    @if (refus(); as r) {
      <div class="gs-carte gs-vide" role="status">
        <i class="ri-briefcase-2-line" aria-hidden="true"></i>
        <p class="mb-2">{{ r | t }}</p>
        <a routerLink="/entreprisedashboard/parametre" class="btn btn-primary btn-sm">{{ 'Ouvrir les paramètres' | t }}</a>
      </div>
    } @else if (donnees(); as d) {
      <div class="row g-3 mb-4" data-test="compteurs-cabinet">
        <div class="col-6 col-xl-3">
          <a routerLink="/entreprisedashboard/mandats" class="gs-carte gs-stat text-decoration-none"><i class="ri-file-list-3-line icone" aria-hidden="true"></i>
            <div><div class="valeur">{{ d.compteurs.mandats_en_cours }}</div><div class="libelle">{{ 'Mandats en cours' | t }}</div></div></a>
        </div>
        <div class="col-6 col-xl-3">
          <div class="gs-carte gs-stat"><i class="ri-alarm-warning-line icone" [class.danger]="d.compteurs.mandats_en_retard > 0" aria-hidden="true"></i>
            <div><div class="valeur" data-test="en-retard">{{ d.compteurs.mandats_en_retard }}</div><div class="libelle">{{ 'En retard' | t }}</div></div></div>
        </div>
        <div class="col-6 col-xl-3">
          <div class="gs-carte gs-stat"><i class="ri-time-line icone attente" aria-hidden="true"></i>
            <div><div class="valeur" data-test="accords-attente">{{ d.compteurs.accords_en_attente }}</div><div class="libelle">{{ 'Accords attendus' | t }}</div></div></div>
        </div>
        <div class="col-6 col-xl-3">
          <div class="gs-carte gs-stat"><i class="ri-calendar-check-line icone succes" aria-hidden="true"></i>
            <div><div class="valeur" data-test="a-rencontrer">{{ d.compteurs.a_rencontrer }}</div><div class="libelle">{{ 'À rencontrer par les clients' | t }}</div></div></div>
        </div>
      </div>
      <p class="resume">
        {{ (d.compteurs.clients_actifs > 1 ? '{n} clients actifs' : '{n} client actif') | t: { n: d.compteurs.clients_actifs } }}
        · {{ (d.compteurs.presentes > 1 ? '{n} personnes présentées en attente d\\'avis' : '{n} personne présentée en attente d\\'avis') | t: { n: d.compteurs.presentes } }}
        · {{ (d.compteurs.mandats_pourvus_90j > 1 ? '{n} mandats pourvus en 90 jours' : '{n} mandat pourvu en 90 jours') | t: { n: d.compteurs.mandats_pourvus_90j } }}
      </p>

      <div class="row g-3">
        <section class="col-lg-7" aria-labelledby="titre-echeances">
          <div class="gs-carte p-3 p-md-4 h-100">
            <h3 id="titre-echeances" class="h6 fw-semibold mb-2">{{ 'Échéances proches' | t }}</h3>
            @if (d.echeances.length) {
              <ul class="liste">
                @for (m of d.echeances; track m.id) {
                  <li data-test="echeance">
                    <a [routerLink]="['/entreprisedashboard/mandats', m.id]">{{ m.reference }} · {{ m.poste }}</a>
                    <span class="petit">{{ m.client?.nom }}</span>
                    <span class="date" [class.retard]="m.en_retard">
                      @if (m.en_retard) { {{ 'En retard depuis le {d}' | t: { d: (m.date_limite | date: 'd MMM') ?? '' } }} }
                      @else if (m.jours_restants === 0) { {{ 'Aujourd\\'hui' | t }} }
                      @else { {{ ((m.jours_restants ?? 0) > 1 ? '{n} jours restants' : '{n} jour restant') | t: { n: m.jours_restants ?? 0 } }} }
                    </span>
                  </li>
                }
              </ul>
            } @else {
              <p class="petit mb-0">{{ 'Aucun mandat ne se termine dans les {n} prochains jours.' | t: { n: d.jours_echeance } }}</p>
            }
          </div>
        </section>
        <section class="col-lg-5" aria-labelledby="titre-avis">
          <div class="gs-carte p-3 p-md-4 h-100">
            <h3 id="titre-avis" class="h6 fw-semibold mb-2">{{ 'Derniers avis des clients' | t }}</h3>
            @if (d.derniers_avis.length) {
              <ul class="liste">
                @for (a of d.derniers_avis; track $index) {
                  <li data-test="dernier-avis">
                    <a [routerLink]="['/entreprisedashboard/mandats', a.mandat_id]">{{ a.candidat }}</a>
                    <span [class]="a.statut === 'retenu' ? 'badge-statut badge-acceptee' : 'badge-statut badge-refusee'">
                      {{ (a.statut === 'retenu' ? 'À rencontrer' : 'Écartée') | t }}</span>
                    <span class="petit d-block w-100">{{ a.mandat }}</span>
                    @if (a.avis_client) { <span class="avis d-block w-100">« {{ a.avis_client }} »</span> }
                  </li>
                }
              </ul>
            } @else {
              <p class="petit mb-0">{{ 'Les avis arrivent quand vos clients ouvrent le lien de la liste courte.' | t }}</p>
            }
          </div>
        </section>
      </div>
    } @else {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
    }
  `,
  styles: `
    .resume { color: var(--nj-encre-douce); font-size: .92rem; margin: -.5rem 0 1rem; }
    .liste { list-style: none; padding: 0; margin: 0; }
    .liste li { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem .8rem; padding: .55rem 0; border-top: 1px solid var(--nj-bordure); }
    .liste li:first-child { border-top: 0; }
    .liste a { font-weight: 600; color: var(--nj-lien); }
    .petit { font-size: .85rem; color: var(--nj-encre-douce); }
    .date { margin-left: auto; font-size: .85rem; font-weight: 600; color: var(--nj-encre); }
    .date.retard { color: var(--nj-danger); }
    .avis { font-size: .9rem; color: var(--nj-encre); }
  `,
})
export class TableauCabinetPage implements OnInit {
  private service = inject(CabinetService);

  readonly donnees = signal<TableauCabinet | null>(null);
  readonly refus = signal<string | null>(null);

  ngOnInit(): void {
    this.service.tableau().subscribe({
      next: (d) => this.donnees.set(d),
      error: (e) => this.refus.set(messageErreurApi(e, 'Le tableau du cabinet n\'a pas pu être chargé.')),
    });
  }
}
