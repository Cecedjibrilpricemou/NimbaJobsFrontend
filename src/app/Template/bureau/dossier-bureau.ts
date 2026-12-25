import { Component, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { DatePipe, formatDate } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { BureauService, ClientBureau, ContexteDossiers, DossierBureau, StatutDossier } from '../../services/bureau/bureau-service';
import { OngletsBureau, StatutDossierBadge } from './bureau-commun';
import { DocumentsDossier } from './documents-dossier';
import { TachesDossier } from './taches-bureau';

/** Actions de statut proposées selon le statut actuel */
const ACTIONS: Record<StatutDossier, { statut: StatutDossier; libelle: string; icone: string }[]> = {
  ouvert: [{ statut: 'en_attente', libelle: 'Mettre en attente', icone: 'ri-pause-circle-line' },
           { statut: 'termine', libelle: 'Terminer', icone: 'ri-checkbox-circle-line' }],
  en_attente: [{ statut: 'ouvert', libelle: 'Reprendre', icone: 'ri-play-circle-line' },
               { statut: 'termine', libelle: 'Terminer', icone: 'ri-checkbox-circle-line' }],
  termine: [{ statut: 'ouvert', libelle: 'Rouvrir', icone: 'ri-restart-line' },
            { statut: 'archive', libelle: 'Archiver', icone: 'ri-archive-line' }],
  archive: [{ statut: 'ouvert', libelle: 'Rouvrir', icone: 'ri-restart-line' }],
};

/** Lot 8.1 « NimbaJobs Bureau » : fiche d'un dossier (un dossier s'archive, il ne se supprime pas) */
@Component({
  selector: 'app-dossier-bureau',
  imports: [TPipe, FormsModule, DatePipe, RouterLink, OngletsBureau, StatutDossierBadge, DocumentsDossier, TachesDossier],
  template: `
    <h2 class="gs-titre-page">{{ 'Bureau' | t }}</h2>
    <app-onglets-bureau [dossiers]="true" />
    <a routerLink="/entreprisedashboard/bureau" class="retour"><i class="ri-arrow-left-line" aria-hidden="true"></i>{{ 'Tous les dossiers' | t }}</a>

    @if (chargement()) {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [aria-label]="'Chargement' | t"></span></div>
    } @else if (dossier(); as d) {
      <article class="gs-carte p-3 p-md-4">
        <header class="entete">
          <h3 class="titre"><span class="numero">#{{ d.numero }}</span> {{ d.titre }}</h3>
          <app-statut-dossier [statut]="d.statut" />
        </header>

        @if (!edition()) {
          <dl class="infos">
            <div><dt>{{ 'Client' | t }}</dt>
              <dd>@if (d.client) { <a [routerLink]="['/entreprisedashboard/bureau/clients', d.client.id]">{{ d.client.nom }}</a>
                @if (d.client_detail?.telephone) { <small class="d-block"><a [href]="'tel:' + tel(d.client_detail!.telephone!)">{{ d.client_detail!.telephone }}</a></small> } }
                @else { {{ 'Dossier interne' | t }} }</dd></div>
            <div><dt>{{ 'Responsable' | t }}</dt><dd>{{ d.responsable ? (d.responsable.nom | t) : ('Personne pour le moment' | t) }}</dd></div>
            <div><dt>{{ 'Échéance' | t }}</dt>
              <dd [class.retard]="d.en_retard">{{ d.echeance ? date(d.echeance) : ('Aucune' | t) }}@if (d.en_retard) {<span>, {{ 'en retard' | t }}</span>}</dd></div>
            <div><dt>{{ 'Créé le' | t }}</dt><dd>{{ d.cree_le ? date(d.cree_le) : '' }}</dd></div>
          </dl>
          @if (d.description) { <p class="description">{{ d.description }}</p> }

          @if (auth.peutAgir('bureau_gerer')) {
            <div class="actions">
              @for (a of actions(d.statut); track a.statut) {
                <button type="button" class="btn btn-sm" [class.btn-primary]="a.statut === 'termine'" [class.btn-light]="a.statut !== 'termine'" [class.border]="a.statut !== 'termine'"
                  [disabled]="envoi()" (click)="changerStatut(a.statut)"><i [class]="a.icone + ' me-1'" aria-hidden="true"></i>{{ a.libelle | t }}</button>
              }
              <button type="button" class="btn btn-sm btn-link ms-auto" (click)="modifier(d)"><i class="ri-edit-line me-1" aria-hidden="true"></i>{{ 'Modifier' | t }}</button>
            </div>
          }
          @if (erreur()) { <p class="text-danger small mt-2 mb-0" role="alert">{{ erreur()! | t }}</p> }
        } @else {
          <form (ngSubmit)="enregistrer()" data-test="formulaire-modifier-dossier">
            <div class="row g-3">
              <div class="col-12">
                <label for="m-titre" class="form-label fw-semibold">{{ 'Titre' | t }} *</label>
                <input id="m-titre" name="titre" class="form-control" maxlength="150" required [(ngModel)]="titre">
              </div>
              <div class="col-md-6">
                <label for="m-client" class="form-label fw-semibold">{{ 'Client' | t }}</label>
                <select id="m-client" name="client" class="form-select" [(ngModel)]="clientId">
                  <option [ngValue]="null">{{ 'Dossier interne (sans client)' | t }}</option>
                  @for (cl of clients(); track cl.id) { <option [ngValue]="cl.id">{{ cl.nom }}</option> }
                </select>
              </div>
              <div class="col-md-6">
                <label for="m-responsable" class="form-label fw-semibold">{{ 'Responsable' | t }}</label>
                <select id="m-responsable" name="responsable" class="form-select" [(ngModel)]="responsableId">
                  <option [ngValue]="null">{{ 'Personne pour le moment' | t }}</option>
                  @for (m of contexte()?.equipe ?? []; track m.id) { <option [ngValue]="m.id">{{ m.nom }} ({{ m.role | t }}) @if (m.absent_jusqu_au) { ({{ 'en absence jusqu\\'au {d}' | t: { d: (m.absent_jusqu_au | date: 'd MMM') } }}) }</option> }
                </select>
              </div>
              <div class="col-md-6">
                <label for="m-echeance" class="form-label fw-semibold">{{ 'Échéance' | t }}</label>
                <input id="m-echeance" name="echeance" type="date" class="form-control" [(ngModel)]="echeance">
              </div>
              <div class="col-12">
                <label for="m-description" class="form-label fw-semibold">{{ 'Description' | t }}</label>
                <textarea id="m-description" name="description" class="form-control" rows="4" maxlength="5000" [(ngModel)]="description"></textarea>
              </div>
            </div>
            @if (erreur()) { <p class="text-danger small mt-2 mb-0" role="alert">{{ erreur()! | t }}</p> }
            <div class="d-flex justify-content-end gap-2 mt-3">
              <button type="button" class="btn btn-light border" (click)="edition.set(false)">{{ 'Annuler' | t }}</button>
              <button type="submit" class="btn btn-primary" [disabled]="!titre.trim() || envoi()">{{ 'Enregistrer' | t }}</button>
            </div>
          </form>
        }
      </article>
      <app-taches-dossier [dossierId]="d.id" [archive]="d.statut === 'archive'" />
      <app-documents-dossier [dossierId]="d.id" [archive]="d.statut === 'archive'" />
    } @else {
      <div class="gs-carte gs-vide"><i class="ri-folder-unknow-line" aria-hidden="true"></i><p class="mb-0">{{ 'Ce dossier n\\'existe pas.' | t }}</p></div>
    }
  `,
  styles: `
    .retour { display: inline-flex; align-items: center; gap: .3rem; color: var(--nj-lien); font-weight: 600; margin-bottom: .8rem; text-decoration: none; }
    .entete { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: .5rem; margin-bottom: 1rem; }
    .titre { font-family: var(--nj-police-titre); font-size: 1.35rem; font-weight: 700; color: var(--nj-encre); margin: 0; overflow-wrap: anywhere; }
    .numero { color: var(--nj-encre-douce); }
    .infos { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: .8rem 1.2rem; margin: 0 0 1rem; }
    .infos dt { font-size: .85rem; font-weight: 400; color: var(--nj-encre-douce); }
    .infos dd { margin: 0; color: var(--nj-encre); font-weight: 600; }
    .infos dd a { color: var(--nj-lien); }
    .infos .retard { color: var(--nj-danger); }
    .description { white-space: pre-line; color: var(--nj-encre); border-top: 1px solid var(--nj-bordure); padding-top: .9rem; margin: 0 0 1rem; }
    .actions { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; border-top: 1px solid var(--nj-bordure); padding-top: .9rem; }
  `,
})
export class DossierBureauPage implements OnInit {
  private service = inject(BureauService);
  private notifications = inject(NotificationService);
  private route = inject(ActivatedRoute);
  private readonly locale = inject(LOCALE_ID);
  readonly auth = inject(AuthService);

  readonly chargement = signal(true);
  readonly dossier = signal<DossierBureau | null>(null);
  readonly contexte = signal<ContexteDossiers | null>(null);
  readonly clients = signal<ClientBureau[]>([]);
  readonly edition = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal<string | null>(null);
  titre = '';
  clientId: number | null = null;
  responsableId: number | null = null;
  echeance = '';
  description = '';

  private get id(): number {
    return Number(this.route.snapshot.paramMap.get('id'));
  }

  ngOnInit(): void {
    this.service.dossier(this.id).subscribe({
      next: ({ dossier, ...contexte }) => { this.dossier.set(dossier); this.contexte.set(contexte); this.chargement.set(false); },
      error: () => this.chargement.set(false),
    });
  }

  actions(statut: StatutDossier) {
    return ACTIONS[statut];
  }

  changerStatut(statut: StatutDossier): void {
    this.envoyer({ statut });
  }

  modifier(d: DossierBureau): void {
    this.titre = d.titre;
    this.clientId = d.client?.id ?? null;
    this.responsableId = d.responsable?.id ?? null;
    this.echeance = d.echeance ?? '';
    this.description = d.description ?? '';
    this.erreur.set(null);
    this.edition.set(true);
    if (!this.clients().length) this.service.clients().subscribe({ next: (r) => this.clients.set(r.clients), error: () => {} });
  }

  enregistrer(): void {
    this.envoyer({ titre: this.titre.trim(), client_id: this.clientId, responsable_id: this.responsableId,
      echeance: this.echeance || null, description: this.description.trim() || null }, true);
  }

  date(d: string): string {
    return formatDate(d, 'd MMMM y', this.locale);
  }

  tel(t: string): string {
    return t.replace(/[^0-9+]/g, '');
  }

  private envoyer(saisie: Parameters<BureauService['modifierDossier']>[1], fermer = false): void {
    this.envoi.set(true);
    this.erreur.set(null);
    this.service.modifierDossier(this.id, saisie).subscribe({
      next: (r) => {
        this.envoi.set(false);
        if (fermer) this.edition.set(false);
        this.notifications.succes(r.message);
        // Recharge le détail (client, description…)
        this.service.dossier(this.id).subscribe({ next: ({ dossier, ...c }) => { this.dossier.set(dossier); this.contexte.set(c); } });
      },
      error: (e) => {
        this.envoi.set(false);
        this.erreur.set(messageErreurApi(e, 'Le dossier n\'a pas pu être enregistré.'));
      },
    });
  }
}
