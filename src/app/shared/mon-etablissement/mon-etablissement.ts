import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../preferences/traduction';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../statut-candidature';
import { ImpactService, MonEtablissement as Donnees } from '../../services/impact/impact-service';

/** Lot 12 : le candidat se rattache à son établissement avec le code reçu (facultatif) */
@Component({
  selector: 'app-mon-etablissement',
  imports: [TPipe, FormsModule],
  template: `
    @if (charge()) {
      <section class="gs-carte p-3 p-md-4" aria-labelledby="titre-etablissement" data-test="mon-etablissement">
        <h3 id="titre-etablissement" class="titre-bloc"><i class="ri-school-line" aria-hidden="true"></i> {{ 'Mon établissement' | t }}
          <span class="facultatif">{{ 'facultatif' | t }}</span></h3>
        @if (donnees()?.etablissement; as e) {
          <p class="mb-1"><strong>{{ e.nom }}</strong>@if (e.ville) {, {{ e.ville }}}</p>
          <p class="aide">{{ 'Votre établissement voit des chiffres d\\'ensemble sur ses étudiants (candidatures, entretiens, placements), jamais votre nom ni vos candidatures.' | t }}</p>
          <button class="btn btn-sm btn-outline-danger" type="button" [disabled]="envoi()" (click)="detacher()">{{ 'Me détacher' | t }}</button>
        } @else {
          <p class="aide">{{ 'Votre école, université ou centre de formation vous a donné un code ? Rattachez-vous pour l\\'aider à suivre l\\'insertion de ses étudiants. Il ne voit jamais votre nom.' | t }}</p>
          <form class="code" (ngSubmit)="rattacher()">
            <label class="visually-hidden" for="code-etablissement">{{ 'Code de l\\'établissement' | t }}</label>
            <input id="code-etablissement" class="form-control" name="code" [(ngModel)]="code" maxlength="12" autocomplete="off" placeholder="ABCD2345">
            <button class="btn btn-outline-primary" type="submit" [disabled]="envoi() || code.trim().length < 6">{{ 'Me rattacher' | t }}</button>
          </form>
        }
      </section>
    }
  `,
  styles: `
    .titre-bloc { font-family: var(--nj-police-titre); font-size: 1.05rem; font-weight: 700; margin: 0 0 .6rem; }
    .titre-bloc i { color: var(--nj-marque); margin-right: .2rem; }
    .facultatif { font-family: inherit; font-weight: 400; font-size: .82rem; color: var(--nj-encre-douce); margin-left: .3rem; }
    .aide { font-size: .9rem; color: var(--nj-encre-douce); }
    .code { display: flex; gap: .5rem; }
    .code input { text-transform: uppercase; letter-spacing: .08em; max-width: 14rem; }
  `,
})
export class MonEtablissement implements OnInit {
  private service = inject(ImpactService);
  private notifications = inject(NotificationService);

  readonly donnees = signal<Donnees | null>(null);
  readonly charge = signal(false);
  readonly envoi = signal(false);
  code = '';

  ngOnInit(): void {
    this.service.monEtablissement().subscribe({
      next: (d) => { this.donnees.set(d); this.charge.set(true); },
      error: () => this.charge.set(false),
    });
  }

  rattacher(): void {
    this.envoi.set(true);
    this.service.rattacher(this.code.trim()).subscribe({
      next: (d) => { this.envoi.set(false); this.code = ''; this.donnees.set(d); if (d.message) this.notifications.succes(d.message); },
      error: (e) => { this.envoi.set(false); this.notifications.erreur(messageErreurApi(e, 'Ce code n\'a pas pu être utilisé.')); },
    });
  }

  detacher(): void {
    this.envoi.set(true);
    this.service.detacher().subscribe({
      next: (r) => { this.envoi.set(false); this.donnees.set({ etablissement: null, depuis: null }); this.notifications.succes(r.message); },
      error: (e) => { this.envoi.set(false); this.notifications.erreur(messageErreurApi(e, 'L\'action n\'a pas pu être enregistrée.')); },
    });
  }
}
