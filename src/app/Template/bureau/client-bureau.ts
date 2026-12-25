import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { BureauService, ClientBureau, DossierBureau, SaisieClient } from '../../services/bureau/bureau-service';
import { ListeDossiers, OngletsBureau } from './bureau-commun';
import { FormulaireClient } from './clients-bureau';

/** Lot 8.1 « NimbaJobs Bureau » : fiche d'un client et ses dossiers */
@Component({
  selector: 'app-client-bureau',
  imports: [TPipe, RouterLink, OngletsBureau, ListeDossiers, FormulaireClient, Confirmation],
  template: `
    <h2 class="gs-titre-page">{{ 'Bureau' | t }}</h2>
    <app-onglets-bureau />
    <a routerLink="/entreprisedashboard/bureau/clients" class="retour"><i class="ri-arrow-left-line" aria-hidden="true"></i>{{ 'Tous les clients' | t }}</a>

    @if (chargement()) {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [aria-label]="'Chargement' | t"></span></div>
    } @else if (client(); as c) {
      <article class="gs-carte p-3 p-md-4 mb-3">
        @if (!edition()) {
          <header class="entete">
            <h3 class="nom"><i [class]="c.type === 'entreprise' ? 'ri-building-line' : 'ri-user-line'" aria-hidden="true"></i> {{ c.nom }}</h3>
            @if (auth.peutAgir('bureau_gerer')) {
              <div class="d-flex gap-1">
                <button type="button" class="gs-btn-action" [title]="'Modifier' | t" [attr.aria-label]="'Modifier le client' | t" (click)="edition.set(true)"><i class="ri-edit-line"></i></button>
                @if (!dossiers().length) {
                  <button type="button" class="gs-btn-action danger" [title]="'Supprimer' | t" [attr.aria-label]="'Supprimer le client' | t" (click)="aSupprimer.set(true)"><i class="ri-delete-bin-line"></i></button>
                }
              </div>
            }
          </header>
          <dl class="infos">
            @if (c.telephone) { <div><dt>{{ 'Téléphone' | t }}</dt><dd><a [href]="'tel:' + tel(c.telephone)">{{ c.telephone }}</a></dd></div> }
            @if (c.email) { <div><dt>{{ 'Email' | t }}</dt><dd><a [href]="'mailto:' + c.email">{{ c.email }}</a></dd></div> }
            @if (c.adresse) { <div><dt>{{ 'Adresse' | t }}</dt><dd>{{ c.adresse }}</dd></div> }
          </dl>
          @if (c.note) { <p class="note"><i class="ri-sticky-note-line me-1" aria-hidden="true"></i>{{ c.note }}</p> }
        } @else {
          <app-formulaire-client [initial]="c" [envoi]="envoi()" [erreur]="erreur()" (enregistrer)="enregistrer($event)" (annuler)="edition.set(false)" />
        }
      </article>

      <section>
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <h3 class="h6 fw-semibold mb-0">{{ 'Dossiers de ce client' | t }}</h3>
          @if (auth.peutAgir('bureau_gerer')) {
            <a class="btn btn-primary btn-sm" routerLink="/entreprisedashboard/bureau" [queryParams]="{ nouveau: 1, client: c.id }">
              <i class="ri-add-line me-1" aria-hidden="true"></i>{{ 'Nouveau dossier' | t }}</a>
          }
        </div>
        @if (dossiers().length) {
          <app-liste-dossiers [dossiers]="dossiers()" [avecClient]="false" />
        } @else {
          <p class="vide">{{ 'Aucun dossier pour ce client.' | t }}</p>
        }
      </section>

      <app-confirmation [ouvert]="aSupprimer()" titre="Supprimer ce client ?" [danger]="true" libelleConfirmer="Supprimer" [enCours]="envoi()"
        [message]="'Le client « {n} » sera supprimé. Il n\\'a aucun dossier.' | t: { n: c.nom }" (confirmer)="supprimer()" (annuler)="aSupprimer.set(false)" />
    } @else {
      <div class="gs-carte gs-vide"><i class="ri-user-unfollow-line" aria-hidden="true"></i><p class="mb-0">{{ 'Ce client n\\'existe pas.' | t }}</p></div>
    }
  `,
  styles: `
    .retour { display: inline-flex; align-items: center; gap: .3rem; color: var(--nj-lien); font-weight: 600; margin-bottom: .8rem; text-decoration: none; }
    .entete { display: flex; justify-content: space-between; align-items: flex-start; gap: .5rem; margin-bottom: .8rem; }
    .nom { font-family: var(--nj-police-titre); font-size: 1.35rem; font-weight: 700; color: var(--nj-encre); margin: 0; overflow-wrap: anywhere; }
    .nom i { color: var(--nj-encre-douce); }
    .infos { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: .8rem 1.2rem; margin: 0; }
    .infos dt { font-size: .85rem; font-weight: 400; color: var(--nj-encre-douce); }
    .infos dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
    .infos a { color: var(--nj-lien); }
    .note { white-space: pre-line; margin: 1rem 0 0; padding-top: .8rem; border-top: 1px solid var(--nj-bordure); color: var(--nj-encre); }
    .vide { color: var(--nj-encre-douce); }
  `,
})
export class ClientBureauPage implements OnInit {
  private service = inject(BureauService);
  private notifications = inject(NotificationService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly auth = inject(AuthService);

  readonly chargement = signal(true);
  readonly client = signal<ClientBureau | null>(null);
  readonly dossiers = signal<DossierBureau[]>([]);
  readonly edition = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal<string | null>(null);
  readonly aSupprimer = signal(false);

  private get id(): number {
    return Number(this.route.snapshot.paramMap.get('id'));
  }

  ngOnInit(): void {
    this.service.client(this.id).subscribe({
      next: (r) => { this.client.set(r.client); this.dossiers.set(r.dossiers); this.chargement.set(false); },
      error: () => this.chargement.set(false),
    });
  }

  enregistrer(saisie: SaisieClient): void {
    this.envoi.set(true);
    this.erreur.set(null);
    this.service.modifierClient(this.id, saisie).subscribe({
      next: (r) => { this.envoi.set(false); this.edition.set(false); this.client.set(r.client); this.notifications.succes(r.message); },
      error: (e) => { this.envoi.set(false); this.erreur.set(messageErreurApi(e, 'Le client n\'a pas pu être modifié.')); },
    });
  }

  supprimer(): void {
    this.envoi.set(true);
    this.service.supprimerClient(this.id).subscribe({
      next: (r) => { this.envoi.set(false); this.notifications.succes(r.message); this.router.navigate(['/entreprisedashboard/bureau/clients']); },
      error: (e) => { this.envoi.set(false); this.aSupprimer.set(false); this.notifications.erreur(messageErreurApi(e, 'Le client n\'a pas pu être supprimé.')); },
    });
  }

  tel(t: string): string {
    return t.replace(/[^0-9+]/g, '');
  }
}
