import { TPipe } from '../../shared/preferences/traduction';
import { Component, inject, input, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ListeMembres, Membre, MembreService } from '../../services/membre/membre-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';

const STATUTS: Record<string, string> = {
  actif: 'Actif',
  invite: 'Invitation envoyée',
  invitation_expiree: 'Invitation expirée',
  retire: 'Retiré',
};

/**
 * Lot 4.1 premium — bloc « Membres » de la fiche entreprise (admin) :
 * liste des membres (rôle, arrivée, dernier accès) et coupure d'accès avec motif.
 */
@Component({
  selector: 'app-fiche-membres',
  imports: [TPipe, DatePipe],
  template: `
    <section class="gs-carte p-3 p-md-4 mb-4" aria-labelledby="titre-membres" data-test="fiche-membres">
      <h5 id="titre-membres" class="text-primary fw-semibold mb-2"><i class="ri-group-line me-1" style="color:var(--gs-icone)"></i> {{ 'Membres' | t }}</h5>
      @if (donnees(); as d) {
      <p class="petit mb-2">{{ 'Propriétaire' | t }} : {{ d.proprietaire.email }} · {{ d.places_utilisees }} / {{ d.limite }} {{ 'place(s) utilisée(s)' | t }}</p>
      @if (!d.membres.length) {
      <p class="petit mb-0">{{ 'Aucun membre invité.' | t }}</p>
      } @else {
      <ul class="membres">
        @for (m of d.membres; track m.id) {
        <li data-test="membre-admin">
          <div class="flex-grow-1">
            <strong>{{ m.prenom }} {{ m.nom }}</strong> <span class="petit">{{ m.email }}</span>
            <small class="petit d-block">{{ m.libelle_role | t }} · {{ statut(m) | t }}@if (m.lecture_seule) { · {{ 'lecture seule' | t }} }
              @if (m.accepte_le) { · {{ 'arrivé le' | t }} {{ m.accepte_le | date: 'dd/MM/yyyy' }} }
              · {{ 'dernier accès' | t }} : {{ m.dernier_acces_le ? (m.dernier_acces_le | date: 'dd/MM/yyyy HH:mm') : '—' }}</small>
            @if (aCouper() === m.id) {
            <div class="encadre mt-2">
              <label class="form-label petit mb-1" [for]="'motif-' + m.id">{{ 'Motif (envoyé au membre)' | t }} <span class="text-danger">*</span></label>
              <textarea [id]="'motif-' + m.id" class="form-control mb-2" rows="2" maxlength="500" [value]="motif()" (input)="motif.set($any($event.target).value)"></textarea>
              <div class="d-flex flex-wrap gap-2">
                <button type="button" class="btn btn-danger btn-sm" [disabled]="motif().trim().length < 5 || envoi()" (click)="couper(m)">{{ 'Couper l\\'accès' | t }}</button>
                <button type="button" class="btn btn-light border btn-sm" (click)="aCouper.set(null)">{{ 'Annuler' | t }}</button>
              </div>
            </div>
            }
          </div>
          @if (m.statut === 'actif' && aCouper() !== m.id) {
          <button type="button" class="btn btn-light border btn-sm text-danger" (click)="ouvrir(m)">{{ 'Couper l\\'accès' | t }}</button>
          }
        </li>
        }
      </ul>
      }
      @if (rolesPerso(d).length) {
      <details class="mt-3" data-test="roles-admin">
        <summary>{{ 'Rôles personnalisés' | t }} ({{ rolesPerso(d).length }})</summary>
        <ul class="membres mt-2">
          @for (r of rolesPerso(d); track r.valeur) {
          <li><div><strong>{{ r.libelle }}</strong> <span class="petit">· {{ r.utilise_par }} {{ 'personne(s)' | t }}</span>
            <small class="petit d-block">@for (p of r.permissions; track p; let dernier = $last) { {{ libellePermission(d, p) | t }}{{ dernier ? '.' : ', ' }} }</small></div></li>
          }
        </ul>
      </details>
      }
      } @else if (erreur()) {
      <p class="petit mb-0">{{ 'Les membres n\\'ont pas pu être chargés.' | t }}</p>
      } @else {
      <span class="spinner-border spinner-border-sm text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span>
      }
    </section>
  `,
  styles: `
    .petit { color: var(--gs-texte-doux); font-size: .9rem; }
    .encadre { padding: .8rem; border: 1px solid var(--gs-bordure); border-radius: 10px; }
    .membres { list-style: none; padding: 0; margin: 0; display: grid; gap: .6rem; }
    .membres li { display: flex; gap: .6rem; align-items: flex-start; padding-bottom: .6rem; border-bottom: 1px solid var(--gs-bordure); }
    details summary { cursor: pointer; color: var(--nj-lien); font-weight: 700; font-size: .92rem; }
    .membres li:last-child { border-bottom: 0; padding-bottom: 0; }
  `,
})
export class FicheMembres implements OnInit {
  private service = inject(MembreService);
  private notifications = inject(NotificationService);

  /** Id du compte (user) du propriétaire de l'entreprise */
  readonly userId = input.required<number>();

  readonly donnees = signal<ListeMembres | null>(null);
  readonly erreur = signal(false);
  readonly aCouper = signal<number | null>(null);
  readonly motif = signal('');
  readonly envoi = signal(false);

  ngOnInit(): void {
    this.service.adminListe(this.userId()).subscribe({
      next: (d) => this.donnees.set(d),
      error: () => this.erreur.set(true),
    });
  }

  rolesPerso(d: ListeMembres) {
    return d.roles.filter((r) => r.personnalise);
  }

  libellePermission(d: ListeMembres, cle: string): string {
    return d.permissions.find((p) => p.valeur === cle)?.libelle ?? cle;
  }

  statut(m: Membre): string {
    return STATUTS[m.statut] ?? m.statut;
  }

  ouvrir(m: Membre): void {
    this.motif.set('');
    this.aCouper.set(m.id);
  }

  couper(m: Membre): void {
    this.envoi.set(true);
    this.service.adminRetirer(m.id, this.motif().trim()).subscribe({
      next: (r) => { this.envoi.set(false); this.aCouper.set(null); this.donnees.set(r); this.notifications.succes(r.message); },
      error: (e) => { this.envoi.set(false); this.notifications.erreur(messageErreurApi(e, 'L’accès n’a pas pu être coupé.')); },
    });
  }
}
