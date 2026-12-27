import { TPipe } from '../../shared/preferences/traduction';
import { Component, inject, input, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AbonnementService, EntreeJournal, EtatPremium, Formule, libelleFormule } from '../../services/abonnement/abonnement-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';

const ACTIONS: Partial<Record<string, string>> = {
  demande: 'Demande créée',
  paiement_declare: 'Paiement déclaré',
  demande_validee: 'Paiement validé',
  demande_refusee: 'Paiement refusé',
  pass_offert: 'Pass offert',
  credits_offerts: 'Crédits offerts',
  pass_prolonge: 'Pass prolongé',
  pass_arrete: 'Pass arrêté',
  pass_termine: 'Pass terminé',
  mise_en_avant: 'Mise à la une',
  mise_en_avant_retiree: 'Retirée de la une',
  mise_en_avant_terminee: 'Fin de la une',
  role_cree: 'Rôle créé',
  role_modifie: 'Rôle modifié',
  role_supprime: 'Rôle supprimé',
};

/**
 * Lot 3.1 premium — bloc « Abonnement » de la fiche entreprise (admin) :
 * formule, crédits, offrir un pass ou des crédits, et journal des actions.
 */
@Component({
  selector: 'app-fiche-abonnement',
  imports: [TPipe, DatePipe, RouterLink],
  template: `
    <section class="gs-carte p-3 p-md-4 mb-4" aria-labelledby="titre-abonnement" data-test="fiche-abonnement">
      <h5 id="titre-abonnement" class="text-primary fw-semibold mb-2"><i class="ri-vip-crown-line me-1" style="color:var(--gs-icone)"></i> {{ 'Abonnement' | t }}</h5>
      @if (etat(); as e) {
      <p class="mb-1"><strong>{{ libelleFormule(e.formule) | t }}</strong>
        @if (e.abonnement; as a) { · {{ 'jusqu\\'au' | t }} {{ a.fin_le | date: 'd MMM yyyy' }} }</p>
      <p class="petit mb-3">{{ e.offres_ouvertes }} {{ 'offre(s) ouverte(s)' | t }} · {{ e.credits.solde }} {{ 'crédit(s)' | t }}</p>

      @if (ouvert() === null) {
      <div class="d-flex flex-wrap gap-2">
        <button type="button" class="btn btn-light border btn-sm" (click)="ouvrir('pass')"><i class="ri-gift-line me-1" aria-hidden="true"></i>{{ 'Offrir un pass' | t }}</button>
        <button type="button" class="btn btn-light border btn-sm" (click)="ouvrir('credits')"><i class="ri-coins-line me-1" aria-hidden="true"></i>{{ 'Offrir des crédits' | t }}</button>
        <a routerLink="/admin/abonnements" class="btn btn-link btn-sm">{{ 'Tous les abonnements' | t }}</a>
      </div>
      } @else {
      <div class="encadre">
        @if (ouvert() === 'pass') {
        <div class="d-flex flex-wrap gap-2 mb-2">
          <div><label class="form-label petit mb-1" for="ab-formule">{{ 'Formule' | t }}</label>
            <select id="ab-formule" class="form-select" [value]="formule()" (change)="formule.set($any($event.target).value)">
              <option value="pro">{{ 'Pass Pro' | t }}</option><option value="entreprise">{{ 'Pass Entreprise' | t }}</option>
              <option value="cabinet">{{ 'Pass Cabinet' | t }}</option>
            </select></div>
          <div><label class="form-label petit mb-1" for="ab-mois">{{ 'Mois' | t }}</label>
            <input id="ab-mois" type="number" min="1" max="24" class="form-control nombre" [value]="nombre()" (input)="nombre.set(+$any($event.target).value)"></div>
        </div>
        } @else {
        <label class="form-label petit mb-1" for="ab-credits">{{ 'Nombre de crédits' | t }}</label>
        <input id="ab-credits" type="number" min="1" max="500" class="form-control nombre mb-2" [value]="nombre()" (input)="nombre.set(+$any($event.target).value)">
        }
        <label class="form-label petit mb-1" for="ab-motif">{{ 'Motif (noté au journal)' | t }} <span class="text-danger">*</span></label>
        <textarea id="ab-motif" class="form-control mb-2" rows="2" maxlength="500" [value]="motif()" (input)="motif.set($any($event.target).value)"></textarea>
        <div class="d-flex flex-wrap gap-2">
          <button type="button" class="btn btn-primary btn-sm" [disabled]="!valide() || envoi()" (click)="offrir()">{{ 'Offrir' | t }}</button>
          <button type="button" class="btn btn-light border btn-sm" (click)="ouvert.set(null)">{{ 'Annuler' | t }}</button>
        </div>
      </div>
      }

      @if (journal().length) {
      <details class="mt-3">
        <summary>{{ 'Journal' | t }} ({{ journal().length }})</summary>
        <ul class="journal mt-2">
          @for (j of journal(); track j.id) {
          <li><strong>{{ (ACTIONS[j.action] ?? j.action) | t }}</strong>@if (detail(j); as dt) { — {{ dt }} }
            <small class="petit d-block">{{ j.created_at | date: 'dd/MM/yyyy HH:mm' }}@if (j.auteur) { · {{ j.auteur.email }} }</small></li>
          }
        </ul>
      </details>
      }
      } @else if (erreur()) {
      <p class="petit mb-0">{{ 'L\\'abonnement n\\'a pas pu être chargé.' | t }}</p>
      } @else {
      <span class="spinner-border spinner-border-sm text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span>
      }
    </section>
  `,
  styles: `
    .petit { color: var(--gs-texte-doux); font-size: .9rem; }
    .encadre { padding: .8rem; border: 1px solid var(--gs-bordure); border-radius: 10px; }
    .nombre { max-width: 7rem; }
    details summary { cursor: pointer; color: var(--nj-lien); font-weight: 700; font-size: .92rem; }
    .journal { list-style: none; padding: 0; margin: 0; display: grid; gap: .45rem; font-size: .92rem; }
  `,
})
export class FicheAbonnement implements OnInit {
  private service = inject(AbonnementService);
  private notifications = inject(NotificationService);

  /** Id du compte (user) de l'entreprise */
  readonly userId = input.required<number>();

  readonly ACTIONS = ACTIONS;
  readonly libelleFormule = libelleFormule;
  readonly etat = signal<EtatPremium | null>(null);
  readonly journal = signal<EntreeJournal[]>([]);
  readonly erreur = signal(false);
  readonly ouvert = signal<'pass' | 'credits' | null>(null);
  readonly formule = signal<Exclude<Formule, 'gratuit'>>('pro');
  readonly nombre = signal(1);
  readonly motif = signal('');
  readonly envoi = signal(false);

  ngOnInit(): void {
    this.charger();
  }

  private charger(): void {
    this.service.entreprise(this.userId()).subscribe({
      next: (r) => {
        const { journal, tarifs: _t, entreprise: _e, ...etat } = r;
        this.etat.set(etat);
        this.journal.set(journal);
      },
      error: () => this.erreur.set(true),
    });
  }

  ouvrir(type: 'pass' | 'credits'): void {
    this.nombre.set(type === 'pass' ? 1 : 5);
    this.motif.set('');
    this.ouvert.set(type);
  }

  valide(): boolean {
    const n = this.nombre();
    const max = this.ouvert() === 'pass' ? 24 : 500;
    return Number.isInteger(n) && n >= 1 && n <= max && this.motif().trim().length >= 5;
  }

  /** Détail lisible d'une ligne du journal */
  detail(j: EntreeJournal): string {
    const d = (j.details ?? {}) as Record<string, string | number>;
    return [d['role'] ?? '', d['offre'] ?? '', d['objet'] ?? '', d['demande'] ?? '', d['mois'] ? `${d['mois']} mois` : '', d['credits'] ? `${d['credits']} crédits` : '',
      d['jours'] ? `+${d['jours']} jours` : '', d['motif'] ?? ''].filter(Boolean).join(' · ');
  }

  offrir(): void {
    if (!this.valide()) return;
    const motif = this.motif().trim();
    const requete = this.ouvert() === 'pass'
      ? this.service.offrirPass(this.userId(), this.formule(), this.nombre(), motif)
      : this.service.offrirCredits(this.userId(), this.nombre(), motif);
    this.envoi.set(true);
    requete.subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.ouvert.set(null);
        this.notifications.succes(r.message);
        this.charger();
      },
      error: (e) => {
        this.envoi.set(false);
        this.notifications.erreur(messageErreurApi(e, 'L’action n’a pas pu être enregistrée.'));
      },
    });
  }
}
