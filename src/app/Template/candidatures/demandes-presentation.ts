import { Component, inject, input, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { CabinetService, PresentationCandidat } from '../../services/cabinet/cabinet-service';

/**
 * Lot C3 « Cabinets » : un cabinet demande l'accord de la personne candidate
 * avant de présenter sa candidature à son client. Elle accepte, refuse, ou retire son accord.
 * Dans « Mes candidatures », le bloc n'apparaît que s'il y a des demandes.
 */
@Component({
  selector: 'app-demandes-presentation',
  imports: [TPipe, RouterLink],
  template: `
    @if (page()) {
      <h2 class="gs-titre-page">{{ 'Présentations aux clients des cabinets' | t }}</h2>
      <p class="gs-sous-titre">{{ 'Un cabinet de recrutement ne montre votre profil à son client qu\\'avec votre accord. Votre CV et vos contacts restent chez le cabinet.' | t }}</p>
    }
    @if (charge()) {
      @if (demandes().length) {
        <section class="gs-carte p-3 p-md-4 mb-3" aria-labelledby="titre-demandes" data-test="demandes-presentation">
          @if (!page()) { <h3 id="titre-demandes" class="h6 fw-semibold mb-2">{{ 'Demandes des cabinets' | t }}</h3> }
          @else { <h3 id="titre-demandes" class="visually-hidden">{{ 'Demandes des cabinets' | t }}</h3> }
          <ul class="liste">
            @for (d of demandes(); track d.id) {
              <li data-test="demande">
                <p class="mb-1">
                  {{ '{c} souhaite présenter votre candidature « {o} » à {n}.' | t: { c: d.cabinet ?? '', o: d.offre ?? d.poste ?? '', n: d.client_confidentiel ? ('un client confidentiel' | t) : (d.client ?? ('un client' | t)) } }}
                </p>
                @if (d.statut === 'en_attente_accord') {
                  <div class="d-flex flex-wrap gap-2">
                    <button type="button" class="btn btn-primary btn-sm" [disabled]="envoi() === d.id" (click)="repondre(d, true)">{{ 'J\\'accepte' | t }}</button>
                    <button type="button" class="btn btn-light border btn-sm" [disabled]="envoi() === d.id" (click)="repondre(d, false)">{{ 'Je refuse' | t }}</button>
                  </div>
                } @else if (d.statut === 'presente') {
                  <p class="etat ok mb-1" data-test="etat-demande"><i class="ri-checkbox-circle-line" aria-hidden="true"></i>
                    {{ 'Accord donné le {d}.' | t: { d: date(d.accord_le) } }}</p>
                  <button type="button" class="btn btn-link btn-sm p-0 text-danger" [disabled]="envoi() === d.id" (click)="repondre(d, false)">{{ 'Retirer mon accord' | t }}</button>
                } @else {
                  <p class="etat mb-1" data-test="etat-demande">{{ 'Vous avez refusé : le client ne voit pas votre profil.' | t }}</p>
                  <button type="button" class="btn btn-link btn-sm p-0" [disabled]="envoi() === d.id" (click)="repondre(d, true)">{{ 'Finalement, j\\'accepte' | t }}</button>
                }
              </li>
            }
          </ul>
        </section>
      } @else if (page()) {
        <div class="gs-carte gs-vide">
          <i class="ri-user-shared-line" aria-hidden="true"></i>
          <p>{{ 'Aucune demande pour le moment.' | t }}</p>
          <a class="btn btn-primary" routerLink="/dashboardetudiant/candidature">{{ 'Mes candidatures' | t }}</a>
        </div>
      }
    }
  `,
  styles: `
    .liste { list-style: none; padding: 0; margin: 0; }
    .liste li { padding: .7rem 0; border-top: 1px solid var(--nj-bordure); }
    .liste li:first-child { border-top: 0; padding-top: 0; }
    .etat { font-size: .9rem; color: var(--nj-encre-douce); }
    .etat.ok { color: var(--nj-succes); }
  `,
})
export class DemandesPresentation implements OnInit {
  private service = inject(CabinetService);
  private notifications = inject(NotificationService);
  private readonly locale = inject(LOCALE_ID);

  /** Page à part (lien de l'email) ou bloc dans « Mes candidatures » */
  readonly page = input(false);
  readonly demandes = signal<PresentationCandidat[]>([]);
  readonly charge = signal(false);
  readonly envoi = signal<number | null>(null);

  ngOnInit(): void {
    this.service.mesPresentations().subscribe({
      next: (r) => { this.demandes.set(r.presentations); this.charge.set(true); },
      error: () => this.charge.set(true),
    });
  }

  repondre(d: PresentationCandidat, accord: boolean): void {
    this.envoi.set(d.id);
    this.service.repondrePresentation(d.id, accord).subscribe({
      next: (r) => {
        this.envoi.set(null);
        this.demandes.update((l) => l.map((x) => (x.id === d.id ? r.presentation : x)));
        this.notifications.succes(r.message);
      },
      error: (e) => { this.envoi.set(null); this.notifications.erreur(messageErreurApi(e, 'Votre réponse n\'a pas pu être enregistrée.')); },
    });
  }

  date(iso: string | null): string {
    return iso ? formatDate(iso, 'd MMMM y', this.locale) : '';
  }
}

/** Page ouverte depuis l'email du cabinet */
@Component({
  selector: 'app-page-presentations',
  imports: [DemandesPresentation],
  template: `<app-demandes-presentation [page]="true" />`,
})
export class PagePresentations {}
