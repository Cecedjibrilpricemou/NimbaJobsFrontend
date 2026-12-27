import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { CabinetService } from '../../services/cabinet/cabinet-service';

/** Lot C1 : passer le compte en compte cabinet (Paramètres de l'entreprise) */
@Component({
  selector: 'app-compte-cabinet',
  imports: [TPipe, RouterLink],
  template: `
    <section class="gs-carte p-3 p-md-4 mb-4" aria-labelledby="titre-cabinet" data-test="compte-cabinet">
      <h5 id="titre-cabinet" class="text-primary fw-semibold mb-2"><i class="ri-briefcase-2-line me-1" style="color:var(--gs-icone)" aria-hidden="true"></i> {{ 'Compte cabinet' | t }}</h5>
      <p class="mb-3">{{ 'Vous êtes un cabinet de recrutement ou d\\'intérim ? Le compte cabinet ajoute les mandats de vos clients. Vos offres, membres et documents restent les mêmes.' | t }}</p>
      <div class="form-check form-switch mb-0">
        <input class="form-check-input" type="checkbox" role="switch" id="cabinet-actif" [checked]="auth.estCabinet()" [disabled]="envoi() || !auth.peutAgir('profil')"
          (change)="basculer($any($event.target).checked)">
        <label class="form-check-label fw-semibold" for="cabinet-actif">{{ 'Je recrute pour des clients (compte cabinet)' | t }}</label>
      </div>
      @if (auth.estCabinet()) {
        <p class="petit mt-2 mb-0">{{ 'Le menu affiche maintenant « Mandats ».' | t }} <a routerLink="/entreprisedashboard/mandats">{{ 'Ouvrir les mandats' | t }}</a></p>
      }
    </section>
  `,
})
export class CompteCabinet {
  private service = inject(CabinetService);
  private notifications = inject(NotificationService);
  readonly auth = inject(AuthService);
  readonly envoi = signal(false);

  basculer(actif: boolean): void {
    this.envoi.set(true);
    this.service.activer(actif).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.auth.chargerDroits();
        this.notifications.succes(r.message);
      },
      error: (e) => {
        this.envoi.set(false);
        this.auth.chargerDroits();
        this.notifications.erreur(messageErreurApi(e, 'Le compte n\'a pas pu être modifié.'));
      },
    });
  }
}
