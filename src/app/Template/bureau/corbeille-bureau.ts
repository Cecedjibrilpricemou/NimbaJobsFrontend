import { Component, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { BureauService, DocumentBureau, Stockage, tailleLisible } from '../../services/bureau/bureau-service';
import { OngletsBureau } from './bureau-commun';
import { iconeDocument } from './documents-dossier';

/**
 * Lot 8.2 : corbeille du Bureau. Les documents y restent (et comptent dans l'espace)
 * jusqu'à ce que le propriétaire les supprime pour de bon.
 */
@Component({
  selector: 'app-corbeille-bureau',
  imports: [TPipe, RouterLink, OngletsBureau, Confirmation],
  template: `
    <h2 class="gs-titre-page">{{ 'Bureau' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Les documents mis à la corbeille restent ici et comptent dans votre espace. Seul le propriétaire du compte peut les supprimer pour de bon.' | t }}</p>
    <app-onglets-bureau />

    @if (chargement()) {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
    } @else if (documents().length) {
      @if (stockage(); as s) {
        @if (s.utilise >= 1024 * 1024) { <p class="stockage">{{ '{n} utilisés sur {max}' | t: { n: taille(s.utilise), max: taille(s.limite) } }}</p> }
      }
      <ul class="liste">
        @for (d of documents(); track d.id) {
          <li data-test="document-corbeille">
            <i [class]="icone(d.nom) + ' icone'" aria-hidden="true"></i>
            <div class="min-w-0">
              <span class="nom">{{ d.nom }}</span>
              <p class="meta">
                @if (d.dossier) { <a [routerLink]="['/entreprisedashboard/bureau/dossiers', d.dossier.id]">{{ d.dossier.libelle }}</a> }
                <span>{{ taille(d.taille_totale ?? d.taille) }}</span>
                @if (d.corbeille_le) { <span>{{ (d.mis_par ? 'Mis à la corbeille par {n} le {d}' : 'Mis à la corbeille le {d}') | t: { n: d.mis_par ?? '', d: date(d.corbeille_le) } }}</span> }
              </p>
            </div>
            <div class="actions">
              @if (auth.peutAgir('bureau_gerer')) {
                <button type="button" class="btn btn-light border btn-sm" [disabled]="envoi()" (click)="restaurer(d)">
                  <i class="ri-arrow-go-back-line me-1" aria-hidden="true"></i>{{ 'Restaurer' | t }}</button>
              }
              @if (proprietaire()) {
                <button type="button" class="gs-btn-action danger" [title]="'Supprimer pour de bon' | t" [attr.aria-label]="('Supprimer pour de bon' | t) + ' ' + d.nom"
                  (click)="aSupprimer.set(d)"><i class="ri-delete-bin-line" aria-hidden="true"></i></button>
              }
            </div>
          </li>
        }
      </ul>
    } @else {
      <div class="gs-carte gs-vide">
        <i class="ri-delete-bin-line" aria-hidden="true"></i>
        <p class="mb-0">{{ 'La corbeille est vide.' | t }}</p>
      </div>
    }

    <app-confirmation [ouvert]="!!aSupprimer()" titre="Supprimer ce document pour de bon ?" [danger]="true" libelleConfirmer="Supprimer pour de bon"
      [enCours]="envoi()" [message]="messageSuppression()" (confirmer)="supprimer()" (annuler)="aSupprimer.set(null)" />
  `,
  styles: `
    .stockage { font-size: .85rem; color: var(--nj-encre-douce); }
    .liste { list-style: none; padding: 0; margin: 0; display: grid; gap: .5rem; }
    .liste > li { display: grid; grid-template-columns: auto 1fr auto; gap: .2rem .8rem; align-items: center; border: 1px solid var(--nj-bordure);
                  border-radius: 12px; padding: .7rem .9rem; background: var(--nj-surface); }
    .icone { font-size: 1.5rem; color: var(--nj-encre-douce); }
    .nom { font-weight: 700; color: var(--nj-encre); overflow-wrap: anywhere; }
    .meta { display: flex; flex-wrap: wrap; gap: .1rem .9rem; margin: .1rem 0 0; font-size: .85rem; color: var(--nj-encre-douce); }
    .meta a { color: var(--nj-lien); }
    .actions { display: flex; gap: .3rem; align-items: center; }
    .min-w-0 { min-width: 0; }
    @media (max-width: 575.98px) { .liste > li { grid-template-columns: auto 1fr; } .actions { grid-column: 1 / -1; justify-content: flex-end; } }
  `,
})
export class CorbeilleBureau implements OnInit {
  private service = inject(BureauService);
  private notifications = inject(NotificationService);
  private readonly locale = inject(LOCALE_ID);
  readonly auth = inject(AuthService);

  readonly chargement = signal(true);
  readonly documents = signal<DocumentBureau[]>([]);
  readonly stockage = signal<Stockage | null>(null);
  readonly proprietaire = signal(false);
  readonly aSupprimer = signal<DocumentBureau | null>(null);
  readonly envoi = signal(false);

  ngOnInit(): void {
    this.service.corbeille().subscribe({
      next: (r) => {
        this.documents.set(r.documents);
        this.stockage.set(r.stockage);
        this.proprietaire.set(r.proprietaire);
        this.chargement.set(false);
      },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'Impossible de charger la corbeille.')); },
    });
  }

  messageSuppression(): string {
    const d = this.aSupprimer();
    return d ? `« ${d.nom} » et toutes ses versions seront effacés. Cette action est définitive.` : '';
  }

  restaurer(d: DocumentBureau): void {
    this.envoi.set(true);
    this.service.restaurerDocument(d.id).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.documents.update((l) => l.filter((x) => x.id !== d.id));
        this.notifications.succes(r.message);
      },
      error: (e) => { this.envoi.set(false); this.notifications.erreur(messageErreurApi(e, 'Le document n\'a pas pu être restauré.')); },
    });
  }

  supprimer(): void {
    const d = this.aSupprimer();
    if (!d) return;
    this.envoi.set(true);
    this.service.supprimerDocument(d.id).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.aSupprimer.set(null);
        this.documents.update((l) => l.filter((x) => x.id !== d.id));
        this.stockage.set(r.stockage);
        this.notifications.succes(r.message);
      },
      error: (e) => {
        this.envoi.set(false);
        this.aSupprimer.set(null);
        this.notifications.erreur(messageErreurApi(e, 'Le document n\'a pas pu être supprimé.'));
      },
    });
  }

  icone(nom: string): string {
    return iconeDocument(nom);
  }

  taille(octets: number): string {
    return tailleLisible(octets);
  }

  date(d: string): string {
    return formatDate(d, 'd MMM y', this.locale);
  }
}
