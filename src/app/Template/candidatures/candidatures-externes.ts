import { Component, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { lienExterne } from '../../shared/lien-candidature';
import { CandidatureExterne, OffresExternesService } from '../../services/offres-externes/offres-externes-service';

/**
 * Candidatures faites sur le site de l'organisme (offres et bourses externes),
 * ajoutées par le candidat avec « J'ai postulé ». Le bloc n'apparaît que s'il y en a.
 */
@Component({
  selector: 'app-candidatures-externes',
  imports: [TPipe, RouterLink],
  template: `
    @if (liste().length) {
      <section class="gs-carte p-3 p-md-4 mt-3" aria-labelledby="titre-externes" data-test="candidatures-externes">
        <h3 id="titre-externes" class="h6 fw-semibold mb-1">{{ 'Sur le site de l\\'organisme' | t }}</h3>
        <p class="aide mb-3">{{ 'Offres où vous avez postulé directement chez l\\'organisme. La réponse arrive de leur côté, pas sur la plateforme.' | t }}</p>
        <ul class="liste">
          @for (c of liste(); track c.id) {
            <li data-test="candidature-externe">
              <div class="min-w-0">
                @if (c.offre) {
                  @if (c.offre.visible) { <a class="titre" [routerLink]="['/dashboardetudiant/offres', c.offre.id]">{{ c.offre.titre }}</a> }
                  @else { <span class="titre">{{ c.offre.titre }}</span> }
                  <p class="meta mb-0">
                    @if (c.offre.organisme) { <span><i class="ri-building-line" aria-hidden="true"></i>{{ c.offre.organisme }}</span> }
                    <span>{{ 'Postulé le {d}' | t: { d: date(c.le) } }}</span>
                    @if (c.offre.date_limite) { <span>{{ 'Date limite : {d}' | t: { d: date(c.offre.date_limite) } }}</span> }
                  </p>
                } @else { <span class="titre">{{ 'Offre supprimée' | t }}</span> }
              </div>
              <div class="actions">
                @if (lien(c); as l) {
                  <a class="btn btn-light border btn-sm" [href]="l" target="_blank" rel="noopener noreferrer">{{ 'Leur site' | t }} <i class="ri-external-link-line" aria-hidden="true"></i></a>
                }
                @if (c.offre) {
                  <button type="button" class="btn btn-link btn-sm text-danger p-0" [disabled]="envoi() === c.id" (click)="retirer(c)">{{ 'Retirer' | t }}</button>
                }
              </div>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    .aide { font-size: .9rem; color: var(--nj-encre-douce); }
    .liste { list-style: none; padding: 0; margin: 0; display: grid; gap: .7rem; }
    .liste li { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .5rem 1rem;
                border-bottom: 1px solid var(--nj-bordure); padding-bottom: .7rem; }
    .liste li:last-child { border-bottom: 0; padding-bottom: 0; }
    .titre { font-weight: 700; color: var(--nj-encre); overflow-wrap: anywhere; }
    a.titre { color: var(--nj-lien); }
    .meta { display: flex; flex-wrap: wrap; gap: .1rem .9rem; font-size: .87rem; color: var(--nj-encre-douce); }
    .meta i { margin-right: .25rem; }
    .actions { display: flex; align-items: center; gap: .8rem; }
    .actions .btn i { margin-left: .2rem; }
    .min-w-0 { min-width: 0; }
  `,
})
export class CandidaturesExternes implements OnInit {
  private service = inject(OffresExternesService);
  private notifications = inject(NotificationService);
  private readonly locale = inject(LOCALE_ID);

  readonly liste = signal<CandidatureExterne[]>([]);
  readonly envoi = signal<number | null>(null);

  ngOnInit(): void {
    this.service.mesCandidatures().subscribe({ next: (l) => this.liste.set(l), error: () => {} });
  }

  lien(c: CandidatureExterne): string | null {
    return lienExterne(c.offre?.lien_candidature);
  }

  retirer(c: CandidatureExterne): void {
    if (!c.offre || this.envoi() !== null) return;
    this.envoi.set(c.id);
    this.service.retirer(c.offre.id).subscribe({
      next: (r) => { this.envoi.set(null); this.liste.update((l) => l.filter((x) => x.id !== c.id)); this.notifications.info(r.message); },
      error: (e) => { this.envoi.set(null); this.notifications.erreur(messageErreurApi(e, 'Impossible de retirer cette offre.')); },
    });
  }

  date(d: string): string {
    return formatDate(d, 'd MMM y', this.locale);
  }
}
