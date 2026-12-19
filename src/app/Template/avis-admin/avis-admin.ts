import { TPipe } from '../../shared/preferences/traduction';
import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AvisAdmin as Avis, AvisService, STATUTS_AVIS, StatutAvis } from '../../services/avis/avis-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { Etoiles } from '../../shared/etoiles/etoiles';

/**
 * Point 15 — modération des avis sur les entreprises.
 * Rien n'est publié sans validation : l'admin publie, ou refuse avec un motif
 * transmis à l'auteur (qui peut corriger et renvoyer).
 */
@Component({
  selector: 'app-avis-admin',
  imports: [TPipe, DatePipe, RouterLink, Etoiles],
  template: `
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h2 class="gs-titre-page">{{ 'Avis sur les entreprises' | t }}</h2>
        <p class="gs-sous-titre mb-0">{{ 'Vérifiez chaque avis avant publication : pas de nom de personne, pas d\\'insulte, pas d\\'information privée.' | t }}</p>
      </div>
    </div>

    <div class="onglets mb-3" role="tablist">
      @for (s of onglets; track s) {
        <button type="button" role="tab" [attr.aria-selected]="statut() === s" [class.actif]="statut() === s" (click)="charger(s)">
          {{ statuts[s].libelle | t }}
          @if (s === 'en_attente' && enAttente()) { <span class="badge text-bg-warning ms-1">{{ enAttente() }}</span> }
        </button>
      }
    </div>

    @if (chargement()) {
      <div class="text-center py-5"><span class="spinner-border text-primary" role="status" [aria-label]="'Chargement' | t"></span></div>
    } @else if (!avis().length) {
      <div class="gs-carte gs-vide"><i class="ri-chat-smile-2-line"></i><p class="mb-0">{{ 'Aucun avis dans cette liste.' | t }}</p></div>
    } @else {
      @for (a of avis(); track a.id) {
      <article class="gs-carte p-3 p-md-4 mb-3">
        <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
          <app-etoiles [valeur]="a.note" /><strong>{{ a.note }}/5</strong>
          <span class="text-muted">{{ a.auteur }}@if (a.poste) { · {{ a.poste }} }</span>
          <a class="ms-auto" [routerLink]="['/entreprises', a.entreprise.id]" target="_blank">{{ a.entreprise.nom }} <i class="ri-external-link-line"></i></a>
        </div>
        <ul class="criteres mb-2">
          @for (c of libellesCriteres(); track c[0]) { <li>{{ c[1] }} : <strong>{{ a.criteres[c[0]] }}/5</strong></li> }
        </ul>
        <p class="texte mb-2">{{ a.commentaire }}</p>
        <p class="small text-muted mb-2">
          {{ 'Écrit par' | t }} {{ a.ecrit_par ?? 'compte supprimé' }} (non affiché publiquement) · reçu le {{ a.cree_le | date: 'd MMM yyyy, HH:mm' }}
        </p>
        @if (a.statut === 'refuse' && a.motif_refus) { <p class="small text-danger mb-2">Motif du refus : {{ a.motif_refus }}</p> }
        @if (a.reponse) { <div class="reponse mb-2"><strong>{{ 'Réponse de l\\'entreprise' | t }}</strong><p class="mb-0">{{ a.reponse }}</p></div> }

        @if (a.statut === 'en_attente') {
          @if (refusOuvert() === a.id) {
            <label class="form-label small" [for]="'motif-' + a.id">{{ 'Motif du refus (envoyé à l\\'auteur) *' | t }}</label>
            <textarea [id]="'motif-' + a.id" class="form-control form-control-sm mb-2" rows="2" maxlength="500"
              [value]="motif()" (input)="motif.set($any($event.target).value)"></textarea>
            <div class="d-flex gap-2">
              <button type="button" class="btn btn-danger btn-sm" [disabled]="!motif().trim() || enCours() === a.id" (click)="moderer(a, 'refuser')">{{ 'Refuser l\\'avis' | t }}</button>
              <button type="button" class="btn btn-light border btn-sm" (click)="refusOuvert.set(null)">{{ 'Annuler' | t }}</button>
            </div>
          } @else {
            <div class="d-flex gap-2">
              <button type="button" class="btn btn-success btn-sm" [disabled]="enCours() === a.id" (click)="moderer(a, 'publier')">
                @if (enCours() === a.id) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> } @else { <i class="ri-check-line me-1"></i> }
                {{ 'Publier' | t }}
              </button>
              <button type="button" class="btn btn-outline-danger btn-sm" (click)="ouvrirRefus(a.id)"><i class="ri-close-line me-1"></i>{{ 'Refuser…' | t }}</button>
            </div>
          }
        }
      </article>
      }
    }
  `,
  styles: `
    .onglets { display: flex; flex-wrap: wrap; gap: .4rem; }
    .onglets button { border: 1px solid var(--gs-bordure); background: var(--gs-surface); color: var(--gs-texte); border-radius: 50rem; padding: .35rem .9rem; font-size: .9rem; }
    .onglets button.actif { background: var(--nj-encre); border-color: var(--nj-encre); color: var(--nj-fond); font-weight: 700; }
    .criteres { list-style: none; padding: 0; display: flex; flex-wrap: wrap; gap: .25rem 1.25rem; font-size: .9rem; color: var(--gs-texte-doux); }
    .texte { white-space: pre-line; }
    .reponse { padding: .5rem .8rem; border-left: 3px solid var(--gs-accent); background: var(--gs-surface-douce); border-radius: 0 10px 10px 0; font-size: .92rem; }
  `,
})
export class AvisAdmin implements OnInit {
  private avisService = inject(AvisService);
  private notifications = inject(NotificationService);

  readonly statuts = STATUTS_AVIS;
  readonly onglets: StatutAvis[] = ['en_attente', 'publie', 'refuse'];
  readonly statut = signal<StatutAvis>('en_attente');
  readonly avis = signal<Avis[]>([]);
  readonly enAttente = signal(0);
  readonly libellesCriteres = signal<[string, string][]>([]);
  readonly chargement = signal(true);
  readonly enCours = signal<number | null>(null);
  readonly refusOuvert = signal<number | null>(null);
  readonly motif = signal('');

  ngOnInit(): void {
    this.charger('en_attente');
  }

  charger(statut: StatutAvis): void {
    this.statut.set(statut);
    this.chargement.set(true);
    this.avisService.liste(statut).subscribe({
      next: (r) => {
        this.avis.set(r.avis);
        this.enAttente.set(r.en_attente);
        this.libellesCriteres.set(Object.entries(r.criteres));
        this.chargement.set(false);
      },
      error: (e) => {
        this.chargement.set(false);
        this.notifications.erreur(messageErreurApi(e, 'Les avis n’ont pas pu être chargés.'));
      },
    });
  }

  ouvrirRefus(id: number): void {
    this.motif.set('');
    this.refusOuvert.set(id);
  }

  moderer(a: Avis, decision: 'publier' | 'refuser'): void {
    this.enCours.set(a.id);
    this.avisService.moderer(a.id, decision, decision === 'refuser' ? this.motif().trim() : undefined).subscribe({
      next: (r) => {
        this.enCours.set(null);
        this.refusOuvert.set(null);
        this.notifications.succes(r.message);
        this.avis.update((liste) => liste.filter((x) => x.id !== a.id));
        this.enAttente.update((n) => Math.max(0, n - 1));
      },
      error: (e) => {
        this.enCours.set(null);
        this.notifications.erreur(messageErreurApi(e, 'La décision n’a pas pu être enregistrée.'));
      },
    });
  }
}
