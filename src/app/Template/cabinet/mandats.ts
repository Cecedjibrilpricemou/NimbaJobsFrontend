import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { MembreEquipe } from '../../services/bureau/bureau-service';
import {
  badgeMandat, CabinetService, LIBELLES_CONTRATS, LIBELLES_STATUTS_MANDAT, Mandat, SaisieMandat,
} from '../../services/cabinet/cabinet-service';
import { FormulaireMandat } from './formulaire-mandat';

/** Lot C1 « Cabinets » : les mandats confiés par les clients */
@Component({
  selector: 'app-mandats',
  imports: [TPipe, FormsModule, RouterLink, DatePipe, FormulaireMandat],
  template: `
    <h2 class="gs-titre-page">{{ 'Mandats' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Chaque mandat est un besoin d\\'un client : le poste, le nombre de personnes, le délai et la personne qui s\\'en occupe.' | t }}</p>

    @if (refus()) {
      <div class="gs-carte gs-vide" role="status">
        <i class="ri-briefcase-2-line" aria-hidden="true"></i>
        <p class="mb-2">{{ refus()! | t }}</p>
        <a routerLink="/entreprisedashboard/parametre" class="btn btn-primary btn-sm">{{ 'Ouvrir les paramètres' | t }}</a>
      </div>
    } @else {
    <div class="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">
      <div class="d-flex flex-wrap gap-2">
        <div>
          <label class="visually-hidden" for="recherche-mandat">{{ 'Rechercher un poste' | t }}</label>
          <input id="recherche-mandat" type="search" class="form-control" [placeholder]="'Rechercher un poste' | t" [ngModel]="q()" (ngModelChange)="rechercher($event)">
        </div>
        <div>
          <label class="visually-hidden" for="filtre-statut">{{ 'Statut' | t }}</label>
          <select id="filtre-statut" class="form-select" [ngModel]="statut()" (ngModelChange)="statut.set($event); charger()">
            <option value="en_cours">{{ 'En cours' | t }}</option>
            <option value="">{{ 'Tous' | t }}</option>
            @for (s of statuts; track s) { <option [value]="s">{{ libellesStatuts[s] | t }}</option> }
          </select>
        </div>
        <div>
          <label class="visually-hidden" for="filtre-client">{{ 'Client' | t }}</label>
          <select id="filtre-client" class="form-select" [ngModel]="clientId()" (ngModelChange)="clientId.set($event); charger()">
            <option [ngValue]="null">{{ 'Tous les clients' | t }}</option>
            @for (c of clients(); track c.id) { <option [ngValue]="c.id">{{ c.nom }}</option> }
          </select>
        </div>
      </div>
      @if (auth.peutAgir('mandats') && !ajout()) {
        <button type="button" class="btn btn-primary" (click)="ajout.set(true)"><i class="ri-add-circle-line me-1" aria-hidden="true"></i>{{ 'Nouveau mandat' | t }}</button>
      }
    </div>

    @if (ajout()) {
      <section class="gs-carte p-3 p-md-4 mb-3">
        <h3 class="h6 fw-semibold mb-3">{{ 'Nouveau mandat' | t }}</h3>
        <app-formulaire-mandat [clients]="clients()" [equipe]="equipe()" [envoi]="envoi()" [erreur]="erreur()" (enregistrer)="creer($event)" (annuler)="ajout.set(false)" />
      </section>
    }

    @if (chargement()) {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [aria-label]="'Chargement' | t"></span></div>
    } @else if (mandats().length) {
      <ul class="mandats">
        @for (m of mandats(); track m.id) {
          <li data-test="mandat">
            <div class="min-w-0">
              <a class="poste" [routerLink]="['/entreprisedashboard/mandats', m.id]">{{ m.reference }} · {{ m.poste }}</a>
              <p class="meta">
                <span><i class="ri-building-line" aria-hidden="true"></i> {{ m.client?.nom ?? ('Client retiré' | t) }}</span>
                <span>{{ (m.nombre_postes > 1 ? '{n} personnes' : '{n} personne') | t: { n: m.nombre_postes } }}</span>
                @if (m.type_contrat) { <span>{{ libellesContrats[m.type_contrat] | t }}</span> }
                @if (m.responsable) { <span><i class="ri-user-line" aria-hidden="true"></i> {{ m.responsable.nom }}</span> }
                @if (m.offres_count) { <span>{{ (m.offres_count > 1 ? '{n} offres' : '{n} offre') | t: { n: m.offres_count } }} · {{ (m.candidatures_count ?? 0) > 1 ? ('{n} candidatures' | t: { n: m.candidatures_count ?? 0 }) : ('{n} candidature' | t: { n: m.candidatures_count ?? 0 }) }}</span> }
              </p>
            </div>
            <div class="droite">
              <span [class]="badge(m.statut)">{{ libellesStatuts[m.statut] | t }}</span>
              @if (m.date_limite) {
                <span class="delai" [class.retard]="m.en_retard">
                  @if (m.en_retard) { {{ 'En retard' | t }} } @else if (m.jours_restants !== null) { {{ (m.jours_restants > 1 ? '{n} jours restants' : '{n} jour restant') | t: { n: m.jours_restants } }} }
                  @else { {{ m.date_limite | date: 'd MMM y' }} }
                </span>
              }
            </div>
          </li>
        }
      </ul>
    } @else {
      <div class="gs-carte gs-vide">
        <i class="ri-file-list-3-line" aria-hidden="true"></i>
        <p class="mb-0">{{ (q().trim() || statut() !== 'en_cours' || clientId() ? 'Aucun mandat ne correspond à ces filtres.' : 'Aucun mandat en cours. Ajoutez le besoin d\\'un client pour commencer.') | t }}</p>
      </div>
    }
    }
  `,
  styles: `
    .mandats { list-style: none; padding: 0; margin: 0; display: grid; gap: .5rem; }
    .mandats li { display: flex; align-items: center; gap: .8rem; background: var(--nj-surface); border: 1px solid var(--nj-bordure); border-radius: 12px; padding: .75rem 1rem; }
    .min-w-0 { min-width: 0; flex: 1; }
    .poste { font-weight: 700; color: var(--nj-encre); text-decoration: none; overflow-wrap: anywhere; }
    .poste:hover { color: var(--nj-lien); text-decoration: underline; }
    .meta { margin: .15rem 0 0; font-size: .88rem; color: var(--nj-encre-douce); display: flex; flex-wrap: wrap; gap: 0 1rem; }
    .droite { display: flex; flex-direction: column; align-items: flex-end; gap: .25rem; }
    .delai { font-size: .82rem; color: var(--nj-encre-douce); white-space: nowrap; }
    .delai.retard { color: var(--nj-danger); font-weight: 600; }
    input[type=search] { min-width: 14rem; }
  `,
})
export class Mandats implements OnInit {
  private service = inject(CabinetService);
  private notifications = inject(NotificationService);
  private router = inject(Router);
  readonly auth = inject(AuthService);

  readonly libellesStatuts = LIBELLES_STATUTS_MANDAT;
  readonly libellesContrats = LIBELLES_CONTRATS;
  readonly statuts = Object.keys(LIBELLES_STATUTS_MANDAT) as (keyof typeof LIBELLES_STATUTS_MANDAT)[];
  readonly badge = badgeMandat;

  readonly chargement = signal(true);
  readonly refus = signal<string | null>(null);
  readonly mandats = signal<Mandat[]>([]);
  readonly clients = signal<{ id: number; nom: string }[]>([]);
  readonly equipe = signal<MembreEquipe[]>([]);
  readonly q = signal('');
  readonly statut = signal('en_cours');
  readonly clientId = signal<number | null>(null);
  readonly ajout = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal<string | null>(null);
  private minuteur?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.service.mandats({ statut: this.statut(), client_id: this.clientId(), q: this.q() }).subscribe({
      next: (r) => {
        this.mandats.set(r.mandats);
        this.clients.set(r.clients);
        this.equipe.set(r.equipe);
        this.chargement.set(false);
      },
      error: (e) => {
        this.chargement.set(false);
        if (e?.status === 403 && e?.error?.cabinet_requis) { this.refus.set(e.error.message); return; }
        this.notifications.erreur(messageErreurApi(e, 'Impossible de charger les mandats.'));
      },
    });
  }

  rechercher(texte: string): void {
    this.q.set(texte);
    clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => this.charger(), 300);
  }

  creer(saisie: SaisieMandat): void {
    this.envoi.set(true);
    this.erreur.set(null);
    this.service.creer(saisie).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.ajout.set(false);
        this.notifications.succes(r.message);
        this.router.navigate(['/entreprisedashboard/mandats', r.mandat.id]);
      },
      error: (e) => { this.envoi.set(false); this.erreur.set(messageErreurApi(e, 'Le mandat n\'a pas pu être créé.')); },
    });
  }
}
