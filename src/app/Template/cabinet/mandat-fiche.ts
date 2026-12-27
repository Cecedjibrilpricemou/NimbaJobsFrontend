import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { MembreEquipe } from '../../services/bureau/bureau-service';
import {
  badgeMandat, CabinetService, FicheMandat, LIBELLES_CONTRATS, LIBELLES_STATUTS_MANDAT, Mandat, OffreMandat, SaisieMandat, StatutMandat,
} from '../../services/cabinet/cabinet-service';
import { FormulaireMandat } from './formulaire-mandat';
import { ListeCourte } from './liste-courte';

/** Lot C1 « Cabinets » : fiche d'un mandat (détails, modification, statut) */
@Component({
  selector: 'app-mandat-fiche',
  imports: [TPipe, RouterLink, DatePipe, FormulaireMandat, ListeCourte],
  template: `
    <a routerLink="/entreprisedashboard/mandats" class="retour"><i class="ri-arrow-left-line" aria-hidden="true"></i> {{ 'Tous les mandats' | t }}</a>

    @if (chargement()) {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [aria-label]="'Chargement' | t"></span></div>
    } @else if (mandat(); as m) {
      <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
        <h2 class="gs-titre-page mb-0">{{ m.reference }} · {{ m.poste }}</h2>
        <span [class]="badge(m.statut)" data-test="statut-mandat">{{ libellesStatuts[m.statut] | t }}</span>
      </div>
      <p class="gs-sous-titre">{{ 'Client' | t }} : <strong>{{ m.client?.nom ?? ('Client retiré' | t) }}</strong></p>

      @if (edition()) {
        <section class="gs-carte p-3 p-md-4 mb-3">
          <h3 class="h6 fw-semibold mb-3">{{ 'Modifier le mandat' | t }}</h3>
          <app-formulaire-mandat [modification]="true" [initial]="saisieInitiale()" [equipe]="equipe()" [envoi]="envoi() !== null" [erreur]="erreur()"
            (enregistrer)="enregistrer($event)" (annuler)="edition.set(false)" />
        </section>
      } @else {
        <section class="gs-carte p-3 p-md-4 mb-3">
          <dl class="details">
            <div><dt>{{ 'Personnes à recruter' | t }}</dt><dd>{{ m.nombre_postes }}</dd></div>
            <div><dt>{{ 'Contrat' | t }}</dt><dd>{{ m.type_contrat ? (libellesContrats[m.type_contrat] | t) : ('Non précisé' | t) }}</dd></div>
            <div><dt>{{ 'Lieu' | t }}</dt><dd>{{ m.lieu ?? ('Non précisé' | t) }}</dd></div>
            <div><dt>{{ 'Date limite' | t }}</dt>
              <dd [class.text-danger]="m.en_retard">{{ m.date_limite ? (m.date_limite | date: 'd MMMM y') : ('Aucune' | t) }}
                @if (m.en_retard) { · {{ 'En retard' | t }} }</dd></div>
            <div><dt>{{ 'Responsable' | t }}</dt><dd>{{ m.responsable?.nom ?? ('Personne' | t) }}</dd></div>
            <div><dt>{{ 'Créé le' | t }}</dt><dd>{{ m.cree_le | date: 'd MMMM y' }}</dd></div>
          </dl>
          @if (m.conditions) {
            <h3 class="h6 fw-semibold mt-3 mb-1">{{ 'Conditions et profil attendu' | t }}</h3>
            <p class="conditions mb-0">{{ m.conditions }}</p>
          }
          @if (auth.peutAgir('mandats')) {
          <div class="d-flex flex-wrap gap-2 mt-3">
            <button type="button" class="btn btn-light border" (click)="edition.set(true)"><i class="ri-edit-line me-1" aria-hidden="true"></i>{{ 'Modifier' | t }}</button>
            @for (a of actions(); track a.statut) {
              <button type="button" [class]="a.classe" [disabled]="envoi() !== null" (click)="changerStatut(a.statut)">
                @if (envoi() === a.statut) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> }
                {{ a.libelle | t }}
              </button>
            }
          </div>
          }
        </section>
      }

      <!-- Lot C2 : offres publiées pour ce mandat -->
      <section class="gs-carte p-3 p-md-4 mb-3" aria-labelledby="titre-offres-mandat">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <h3 id="titre-offres-mandat" class="h6 fw-semibold mb-0">{{ 'Offres publiées' | t }}
            <span class="compte">{{ (m.candidatures_count ?? 0) > 1 ? ('{n} candidatures' | t: { n: m.candidatures_count ?? 0 }) : ('{n} candidature' | t: { n: m.candidatures_count ?? 0 }) }}</span></h3>
          @if (auth.peutAgir('offres') && (m.statut === 'ouvert' || m.statut === 'suspendu')) {
            <a class="btn btn-primary btn-sm" routerLink="/entreprisedashboard/ajoutoffre" [queryParams]="{ mandat: m.id }">
              <i class="ri-add-circle-line me-1" aria-hidden="true"></i>{{ 'Publier une offre pour ce mandat' | t }}</a>
          }
        </div>
        @if (offres().length) {
          <ul class="offres">
            @for (o of offres(); track o.id) {
              <li data-test="offre-mandat">
                <a [routerLink]="['/entreprisedashboard/afficher', o.id]">{{ o.titre }}</a>
                @if (o.client_confidentiel) { <span class="confidentiel"><i class="ri-lock-line" aria-hidden="true"></i> {{ 'Client confidentiel' | t }}</span> }
                <span class="compte">{{ (o.candidatures_count > 1 ? '{n} candidatures' : '{n} candidature') | t: { n: o.candidatures_count } }}</span>
              </li>
            }
          </ul>
        } @else {
          <p class="mb-0 compte">{{ 'Aucune offre pour ce mandat. Publiez-en une : le client peut rester confidentiel.' | t }}</p>
        }
      </section>

      <!-- Lot C3 : liste courte et avis du client -->
      <app-liste-courte [mandatId]="m.id" [enCours]="m.statut === 'ouvert' || m.statut === 'suspendu'" [fiche]="fiche()" />
    }
  `,
  styles: `
    .retour { display: inline-flex; align-items: center; gap: .3rem; margin-bottom: .75rem; color: var(--nj-lien); text-decoration: none; font-weight: 600; }
    .details { display: grid; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); gap: .75rem 1.5rem; margin: 0; }
    .details dt { font-size: .82rem; color: var(--nj-encre-douce); font-weight: 600; }
    .details dd { margin: 0; font-weight: 600; color: var(--nj-encre); }
    .conditions { white-space: pre-line; color: var(--nj-encre); }
    .offres { list-style: none; padding: 0; margin: 0; display: grid; gap: .4rem; }
    .offres li { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem 1rem; padding: .5rem 0; border-top: 1px solid var(--nj-bordure); }
    .offres a { font-weight: 600; color: var(--nj-lien); }
    .compte { font-size: .85rem; color: var(--nj-encre-douce); font-weight: 400; }
    .confidentiel { font-size: .82rem; color: var(--nj-encre-douce); }
  `,
})
export class MandatFiche implements OnInit {
  private service = inject(CabinetService);
  private notifications = inject(NotificationService);
  private route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);

  readonly libellesStatuts = LIBELLES_STATUTS_MANDAT;
  readonly libellesContrats = LIBELLES_CONTRATS;
  readonly badge = badgeMandat;

  readonly chargement = signal(true);
  readonly mandat = signal<Mandat | null>(null);
  readonly offres = signal<OffreMandat[]>([]);
  readonly fiche = signal<FicheMandat | null>(null);
  readonly equipe = signal<MembreEquipe[]>([]);
  readonly edition = signal(false);
  /** Action en cours : 'modifier' ou le statut demandé */
  readonly envoi = signal<string | null>(null);
  readonly erreur = signal<string | null>(null);

  readonly saisieInitiale = computed<SaisieMandat | null>(() => {
    const m = this.mandat();
    return m && { poste: m.poste, nombre_postes: m.nombre_postes, type_contrat: m.type_contrat, lieu: m.lieu, date_limite: m.date_limite,
      conditions: m.conditions, responsable_id: m.responsable?.actif ? m.responsable.id : null };
  });

  /** Boutons de statut selon l'état du mandat */
  readonly actions = computed(() => {
    const s = this.mandat()?.statut;
    const liste: { statut: StatutMandat; libelle: string; classe: string }[] = [];
    if (s === 'ouvert') liste.push({ statut: 'pourvu', libelle: 'Marquer pourvu', classe: 'btn btn-primary' },
      { statut: 'suspendu', libelle: 'Suspendre', classe: 'btn btn-light border' }, { statut: 'annule', libelle: 'Annuler le mandat', classe: 'btn btn-outline-danger' });
    if (s === 'suspendu') liste.push({ statut: 'ouvert', libelle: 'Reprendre', classe: 'btn btn-primary' },
      { statut: 'annule', libelle: 'Annuler le mandat', classe: 'btn btn-outline-danger' });
    if (s === 'pourvu' || s === 'annule') liste.push({ statut: 'ouvert', libelle: 'Rouvrir', classe: 'btn btn-light border' });
    return liste;
  });

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.service.mandat(id).subscribe({
      next: (r) => { this.mandat.set(r.mandat); this.offres.set(r.offres ?? []); this.fiche.set(r); this.chargement.set(false); },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'Mandat introuvable.')); },
    });
    // L'équipe sert au choix du responsable
    this.service.mandats({ statut: 'en_cours' }).subscribe({ next: (r) => this.equipe.set(r.equipe), error: () => {} });
  }

  enregistrer(saisie: SaisieMandat): void {
    this.envoyer('modifier', saisie, () => this.edition.set(false));
  }

  changerStatut(statut: StatutMandat): void {
    this.envoyer(statut, { statut });
  }

  private envoyer(cle: string, saisie: SaisieMandat, apres?: () => void): void {
    const m = this.mandat();
    if (!m) return;
    this.envoi.set(cle);
    this.erreur.set(null);
    this.service.modifier(m.id, saisie).subscribe({
      next: (r) => { this.envoi.set(null); this.mandat.set(r.mandat); this.notifications.succes(r.message); apres?.(); },
      error: (e) => {
        this.envoi.set(null);
        const message = messageErreurApi(e, 'Le mandat n\'a pas pu être enregistré.');
        if (cle === 'modifier') this.erreur.set(message); else this.notifications.erreur(message);
      },
    });
  }
}
