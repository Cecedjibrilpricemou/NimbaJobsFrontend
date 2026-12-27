import { Component, computed, inject, input, LOCALE_ID, linkedSignal, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import {
  badgePresentation, CabinetService, CandidatureDisponible, FicheMandat, LIBELLES_PRESENTATION, LienClient, PresentationCabinet,
} from '../../services/cabinet/cabinet-service';

/**
 * Lot C3 « Cabinets » : liste courte d'un mandat et lien d'avis du client.
 * Le client ne voit une personne qu'après son accord ; il ne voit jamais ses contacts.
 */
@Component({
  selector: 'app-liste-courte',
  imports: [TPipe, FormsModule],
  template: `
    <section class="gs-carte p-3 p-md-4 mb-3" aria-labelledby="titre-liste-courte" data-test="liste-courte">
      <h3 id="titre-liste-courte" class="h6 fw-semibold mb-1">{{ 'Liste courte pour le client' | t }}</h3>
      <p class="aide">{{ 'Chaque personne reçoit un email et doit donner son accord avant que le client voie son profil. Ses contacts restent chez vous.' | t }}</p>

      @if (presentations().length) {
        <ul class="liste">
          @for (p of presentations(); track p.id) {
            <li data-test="presentation">
              <div class="ligne">
                <strong>{{ p.candidat }}</strong>
                <span [class]="badge(p.statut)" data-test="statut-presentation">{{ libelles[p.statut] | t }}</span>
                @if (p.offre) { <span class="petit">{{ p.offre }}</span> }
                @if (peutAgir() && p.statut !== 'retire') {
                  <button type="button" class="btn btn-link btn-sm text-danger ms-auto p-0" [disabled]="envoi()" (click)="retirer(p)">{{ 'Retirer' | t }}</button>
                }
              </div>
              @if (p.note_cabinet) { <p class="note">{{ 'Votre note' | t }} : {{ p.note_cabinet }}</p> }
              @if (p.avis_client) { <p class="avis" data-test="avis-client"><i class="ri-chat-quote-line" aria-hidden="true"></i> {{ 'Avis du client' | t }} : {{ p.avis_client }}</p> }
            </li>
          }
        </ul>
      } @else {
        <p class="petit">{{ 'Personne dans la liste courte pour le moment.' | t }}</p>
      }

      @if (peutAgir() && enCours()) {
        @if (disponibles().length) {
          <form class="ajout" (ngSubmit)="ajouter()">
            <div class="flex-grow-1">
              <label for="candidature-presentee" class="form-label">{{ 'Candidature à présenter' | t }}</label>
              <select id="candidature-presentee" class="form-select" name="candidature" [(ngModel)]="choix" data-test="choix-candidature">
                <option [ngValue]="null">{{ 'Choisir' | t }}</option>
                @for (c of disponibles(); track c.id) { <option [ngValue]="c.id">{{ c.candidat }}@if (c.offre) { — {{ c.offre }} }</option> }
              </select>
            </div>
            <div class="flex-grow-1">
              <label for="note-presentation" class="form-label">{{ 'Note pour le client (facultatif)' | t }}</label>
              <input id="note-presentation" class="form-control" name="note" maxlength="2000" [(ngModel)]="note"
                [placeholder]="'Ex. : 5 ans en agence, disponible tout de suite' | t">
            </div>
            <button type="submit" class="btn btn-primary align-self-end" [disabled]="!choix || envoi()">
              @if (envoi()) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> }
              {{ 'Demander l\\'accord' | t }}</button>
          </form>
        } @else if (!presentations().length) {
          <p class="petit mb-0">{{ 'Les candidatures reçues sur les offres de ce mandat apparaîtront ici.' | t }}</p>
        }
      }

      @if (peutAgir()) {
        <div class="lien" data-test="lien-client">
          <h4 class="sous-titre"><i class="ri-link me-1" aria-hidden="true"></i>{{ 'Lien pour le client' | t }}</h4>
          @if (url(); as u) {
            <p class="mb-2 small">{{ 'Envoyez ce lien à votre client. Sans compte, il voit les personnes qui ont donné leur accord et donne son avis.' | t }}</p>
            <div class="input-group">
              <input class="form-control" readonly [value]="u" [attr.aria-label]="'Lien pour le client' | t" data-test="url-client">
              <button type="button" class="btn btn-primary" (click)="copier(u)"><i class="ri-file-copy-line me-1" aria-hidden="true"></i>{{ 'Copier' | t }}</button>
            </div>
            <p class="petit mt-2 mb-0">{{ 'Valable jusqu\\'au {d}. Il ne sera plus affiché après avoir quitté la page.' | t: { d: date(lien().expire_le) } }}</p>
            <button type="button" class="btn btn-link btn-sm p-0 mt-1 text-danger" [disabled]="envoi()" (click)="desactiver()">{{ 'Désactiver le lien' | t }}</button>
          } @else if (lien().actif) {
            <p class="mb-2 small">{{ 'Un lien est actif jusqu\\'au {d}.' | t: { d: date(lien().expire_le) } }}</p>
            <div class="d-flex flex-wrap gap-2">
              <button type="button" class="btn btn-light border btn-sm" [disabled]="envoi()" (click)="creerLien()">{{ 'Créer un nouveau lien' | t }}</button>
              <button type="button" class="btn btn-link btn-sm text-danger" [disabled]="envoi()" (click)="desactiver()">{{ 'Désactiver le lien' | t }}</button>
            </div>
          } @else if (enCours()) {
            <p class="mb-2 small">{{ 'Le client reçoit un lien valable 30 jours, sans créer de compte.' | t }}</p>
            <button type="button" class="btn btn-light border btn-sm" [disabled]="envoi()" (click)="creerLien()" data-test="creer-lien-client">{{ 'Créer un lien pour le client' | t }}</button>
          } @else {
            <p class="petit mb-0">{{ 'Mandat clôturé : rouvrez-le pour envoyer un lien au client.' | t }}</p>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .aide { font-size: .9rem; color: var(--nj-encre-douce); margin-bottom: .75rem; }
    .liste { list-style: none; padding: 0; margin: 0 0 .75rem; }
    .liste li { padding: .6rem 0; border-top: 1px solid var(--nj-bordure); }
    .ligne { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem .8rem; }
    .petit { font-size: .85rem; color: var(--nj-encre-douce); }
    .note, .avis { margin: .3rem 0 0; font-size: .9rem; color: var(--nj-encre); }
    .avis { background: var(--nj-info-fond); border-radius: .5rem; padding: .4rem .6rem; }
    .ajout { display: flex; flex-wrap: wrap; gap: .75rem; padding-top: .75rem; border-top: 1px solid var(--nj-bordure); }
    .lien { margin-top: 1rem; padding-top: .75rem; border-top: 1px solid var(--nj-bordure); }
    .sous-titre { font-size: .95rem; font-weight: 700; margin-bottom: .4rem; }
  `,
})
export class ListeCourte {
  private service = inject(CabinetService);
  private notifications = inject(NotificationService);
  private readonly locale = inject(LOCALE_ID);
  private readonly auth = inject(AuthService);

  readonly mandatId = input.required<number>();
  readonly enCours = input(true);
  readonly fiche = input<FicheMandat | null>(null);

  readonly libelles = LIBELLES_PRESENTATION;
  readonly badge = badgePresentation;

  readonly presentations = linkedSignal<PresentationCabinet[]>(() => this.fiche()?.presentations ?? []);
  readonly disponibles = linkedSignal<CandidatureDisponible[]>(() => this.fiche()?.candidatures_disponibles ?? []);
  readonly lien = linkedSignal<LienClient>(() => this.fiche()?.lien_client ?? { actif: false, expire_le: null });
  readonly url = signal<string | null>(null);
  readonly envoi = signal(false);
  readonly peutAgir = computed(() => this.auth.peutAgir('mandats'));

  choix: number | null = null;
  note = '';

  ajouter(): void {
    const id = this.choix;
    if (!id || this.envoi()) return;
    this.envoi.set(true);
    this.service.ajouterPresentation(this.mandatId(), id, this.note.trim() || null).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.presentations.update((l) => [...l, r.presentation]);
        this.disponibles.update((l) => l.filter((c) => c.id !== id));
        this.choix = null;
        this.note = '';
        this.notifications.succes(r.message);
      },
      error: (e) => { this.envoi.set(false); this.notifications.erreur(messageErreurApi(e, 'La candidature n\'a pas pu être ajoutée.')); },
    });
  }

  retirer(p: PresentationCabinet): void {
    this.envoi.set(true);
    this.service.retirerPresentation(this.mandatId(), p.id).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.presentations.update((l) => l.filter((x) => x.id !== p.id));
        this.disponibles.update((l) => [...l, { id: p.candidature_id, candidat: p.candidat, offre: p.offre, status: '' }]);
        this.notifications.succes(r.message);
      },
      error: (e) => { this.envoi.set(false); this.notifications.erreur(messageErreurApi(e, 'La personne n\'a pas pu être retirée.')); },
    });
  }

  creerLien(): void {
    this.envoi.set(true);
    this.service.creerLienClient(this.mandatId()).subscribe({
      next: (r) => { this.envoi.set(false); this.url.set(r.url); this.lien.set(r.lien_client); this.notifications.succes(r.message); },
      error: (e) => { this.envoi.set(false); this.notifications.erreur(messageErreurApi(e, 'Le lien n\'a pas pu être créé.')); },
    });
  }

  desactiver(): void {
    this.envoi.set(true);
    this.service.desactiverLienClient(this.mandatId()).subscribe({
      next: (r) => { this.envoi.set(false); this.url.set(null); this.lien.set(r.lien_client); this.notifications.succes(r.message); },
      error: (e) => { this.envoi.set(false); this.notifications.erreur(messageErreurApi(e, 'Le lien n\'a pas pu être désactivé.')); },
    });
  }

  copier(u: string): void {
    navigator.clipboard?.writeText(u).then(
      () => this.notifications.succes('Lien copié.'),
      () => this.notifications.erreur('Copiez le lien à la main.'),
    );
  }

  date(iso: string | null): string {
    return iso ? formatDate(iso, 'd MMMM y', this.locale) : '';
  }
}
