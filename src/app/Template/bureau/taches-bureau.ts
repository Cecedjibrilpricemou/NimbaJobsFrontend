import { Component, inject, input, LOCALE_ID, OnInit, output, signal } from '@angular/core';
import { DatePipe, formatDate } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { BureauService, MembreEquipe, SaisieTache, TacheBureau } from '../../services/bureau/bureau-service';
import { OngletsBureau } from './bureau-commun';

/** Lot 8.3 : liste de tâches avec case à cocher (dossier, « Tâches ») */
@Component({
  selector: 'app-liste-taches',
  imports: [TPipe, RouterLink],
  template: `
    <ul class="taches">
      @for (t of taches(); track t.id) {
        <li data-test="tache" [class.faite]="t.fait">
          <input type="checkbox" class="form-check-input" [id]="'tache-' + t.id" [checked]="t.fait" [disabled]="!peutCocher(t)"
            (change)="cocher.emit({ tache: t, fait: $any($event.target).checked, champ: $any($event.target) })">
          <div class="min-w-0">
            <label class="titre" [for]="'tache-' + t.id">{{ t.titre }}</label>
            <p class="meta">
              @if (avecDossier() && t.dossier) { <a [routerLink]="['/entreprisedashboard/bureau/dossiers', t.dossier.id]">{{ t.dossier.libelle }}</a> }
              @if (t.assigne) { <span [class.ancien]="!t.assigne.actif"><i class="ri-user-line" aria-hidden="true"></i>{{ t.assigne.id === moi() ? ('Moi' | t) : (t.assigne.nom | t) }}</span> }
              @if (t.fait && t.fait_le) { <span>{{ 'Faite le {d}' | t: { d: date(t.fait_le) } }}</span> }
              @else if (t.echeance) {
                <span [class.retard]="t.en_retard"><i class="ri-calendar-event-line" aria-hidden="true"></i>
                  @if (t.en_retard) { {{ 'En retard :' | t }} } {{ date(t.echeance) }}</span>
              }
            </p>
          </div>
          @if (auth.peutAgir('bureau_gerer')) {
            <button type="button" class="gs-btn-action danger" [title]="'Supprimer' | t" [attr.aria-label]="('Supprimer la tâche' | t) + ' ' + t.titre"
              (click)="supprimer.emit(t)"><i class="ri-delete-bin-line" aria-hidden="true"></i></button>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    .taches { list-style: none; padding: 0; margin: 0; display: grid; gap: .4rem; }
    li { display: grid; grid-template-columns: auto 1fr auto; gap: .2rem .7rem; align-items: start; border: 1px solid var(--nj-bordure);
         border-radius: 12px; padding: .6rem .8rem; background: var(--nj-surface); }
    .form-check-input { width: 1.25rem; height: 1.25rem; margin-top: .15rem; cursor: pointer; }
    .titre { font-weight: 600; color: var(--nj-encre); cursor: pointer; overflow-wrap: anywhere; }
    .faite .titre { text-decoration: line-through; color: var(--nj-encre-douce); }
    .meta { display: flex; flex-wrap: wrap; gap: .1rem .9rem; margin: .1rem 0 0; font-size: .85rem; color: var(--nj-encre-douce); }
    .meta i { margin-right: .25rem; }
    .meta a { color: var(--nj-lien); }
    .retard { color: var(--nj-danger); font-weight: 600; }
    .ancien { font-style: italic; }
    .min-w-0 { min-width: 0; }
  `,
})
export class ListeTaches {
  readonly auth = inject(AuthService);
  private readonly locale = inject(LOCALE_ID);
  readonly taches = input.required<TacheBureau[]>();
  readonly moi = input<number | null>(null);
  readonly avecDossier = input(false);
  readonly cocher = output<{ tache: TacheBureau; fait: boolean; champ: HTMLInputElement }>();
  readonly supprimer = output<TacheBureau>();

  /** « gérer », ou la personne à qui la tâche est confiée */
  peutCocher(t: TacheBureau): boolean {
    return this.auth.peutAgir('bureau_gerer') || (!!t.assigne && t.assigne.id === this.moi() && this.auth.peutAgir('bureau'));
  }

  date(d: string): string {
    return formatDate(d, 'd MMM y', this.locale);
  }
}

/** Lot 8.3 : ajout rapide d'une tâche */
@Component({
  selector: 'app-formulaire-tache',
  imports: [TPipe, FormsModule, DatePipe],
  template: `
    <form class="ajout" (ngSubmit)="valider()" data-test="formulaire-tache">
      <div class="champ titre">
        <label class="visually-hidden" [for]="prefixe() + '-titre'">{{ 'Nouvelle tâche' | t }}</label>
        <input [id]="prefixe() + '-titre'" name="titre" class="form-control" maxlength="200" [(ngModel)]="titre" [placeholder]="'Nouvelle tâche' | t">
      </div>
      <div class="champ">
        <label class="visually-hidden" [for]="prefixe() + '-assigne'">{{ 'Pour qui' | t }}</label>
        <select [id]="prefixe() + '-assigne'" name="assigne" class="form-select" [(ngModel)]="assigneId">
          <option [ngValue]="null">{{ 'Personne pour le moment' | t }}</option>
          @for (m of equipe(); track m.id) { <option [ngValue]="m.id">{{ m.nom }} @if (m.absent_jusqu_au) { ({{ 'en absence jusqu\\'au {d}' | t: { d: (m.absent_jusqu_au | date: 'd MMM') } }}) }</option> }
        </select>
      </div>
      <div class="champ">
        <label class="visually-hidden" [for]="prefixe() + '-echeance'">{{ 'Échéance' | t }}</label>
        <input [id]="prefixe() + '-echeance'" name="echeance" type="date" class="form-control" [(ngModel)]="echeance">
      </div>
      <button type="submit" class="btn btn-primary" [disabled]="!titre.trim() || envoi()"><i class="ri-add-line me-1" aria-hidden="true"></i>{{ 'Ajouter' | t }}</button>
    </form>
    @if (erreur()) { <p class="text-danger small mt-1 mb-0" role="alert">{{ erreur()! | t }}</p> }
  `,
  styles: `
    .ajout { display: flex; flex-wrap: wrap; gap: .5rem; }
    .champ.titre { flex: 1 1 14rem; }
    .champ { flex: 0 1 11rem; }
    @media (max-width: 575.98px) { .champ { flex: 1 1 100%; } .ajout .btn { width: 100%; } }
  `,
})
export class FormulaireTache implements OnInit {
  readonly equipe = input<MembreEquipe[]>([]);
  readonly moi = input<number | null>(null);
  readonly envoi = input(false);
  readonly erreur = input<string | null>(null);
  readonly prefixe = input('t');
  readonly enregistrer = output<SaisieTache>();
  titre = '';
  assigneId: number | null = null;
  echeance = '';

  ngOnInit(): void {
    this.assigneId = this.moi();
  }

  valider(): void {
    if (!this.titre.trim()) return;
    this.enregistrer.emit({ titre: this.titre.trim(), assigne_id: this.assigneId, echeance: this.echeance || null });
  }

  /** Vide le formulaire après un ajout réussi */
  vider(): void {
    this.titre = '';
    this.echeance = '';
  }
}

/** Mise à jour commune après avoir coché ou supprimé */
function remplacer(liste: TacheBureau[], t: TacheBureau): TacheBureau[] {
  return liste.map((x) => (x.id === t.id ? t : x));
}

/** Lot 8.3 : tâches d'un dossier (fiche dossier) */
@Component({
  selector: 'app-taches-dossier',
  imports: [TPipe, ListeTaches, FormulaireTache],
  template: `
    <section class="gs-carte p-3 p-md-4 mt-3" data-test="taches-dossier">
      <header class="entete">
        <h3 class="titre">{{ 'Tâches' | t }}</h3>
        @if (total() > 0) { <span class="compte">{{ '{n} sur {max} faites' | t: { n: faites(), max: total() } }}</span> }
      </header>
      @if (chargement()) {
        <div class="text-center py-3"><span class="spinner-border spinner-border-sm text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
      } @else {
        @if (taches().length) {
          <app-liste-taches [taches]="taches()" [moi]="moi()" (cocher)="cocher($event.tache, $event.fait, $event.champ)" (supprimer)="supprimer($event)" />
        } @else {
          <p class="vide">{{ 'Aucune tâche dans ce dossier.' | t }}</p>
        }
        @if (auth.peutAgir('bureau_gerer') && !archive()) {
          <div class="mt-3">
            <app-formulaire-tache #formulaire prefixe="td" [equipe]="equipe()" [moi]="moi()" [envoi]="envoi()" [erreur]="erreur()"
              (enregistrer)="ajouter($event, formulaire)" />
          </div>
        }
      }
    </section>
  `,
  styles: `
    .entete { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .5rem; margin-bottom: .7rem; }
    .titre { font-family: var(--nj-police-titre); font-size: 1.15rem; font-weight: 700; color: var(--nj-encre); margin: 0; }
    .compte { font-size: .9rem; color: var(--nj-encre-douce); }
    .vide { color: var(--nj-encre-douce); margin: 0; }
  `,
})
export class TachesDossier implements OnInit {
  private service = inject(BureauService);
  private notifications = inject(NotificationService);
  readonly auth = inject(AuthService);
  readonly dossierId = input.required<number>();
  readonly archive = input(false);

  readonly chargement = signal(true);
  readonly taches = signal<TacheBureau[]>([]);
  readonly equipe = signal<MembreEquipe[]>([]);
  readonly moi = signal<number | null>(null);
  readonly envoi = signal(false);
  readonly erreur = signal<string | null>(null);

  total(): number { return this.taches().length; }
  faites(): number { return this.taches().filter((t) => t.fait).length; }

  ngOnInit(): void {
    this.service.taches({ dossier_id: this.dossierId(), etat: 'toutes' }).subscribe({
      next: (r) => { this.taches.set(r.taches); this.equipe.set(r.equipe); this.moi.set(r.moi); this.chargement.set(false); },
      error: () => this.chargement.set(false),
    });
  }

  ajouter(saisie: SaisieTache, formulaire: FormulaireTache): void {
    this.envoi.set(true);
    this.erreur.set(null);
    this.service.creerTache({ ...saisie, dossier_id: this.dossierId() }).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.taches.update((l) => [...l.filter((t) => !t.fait), r.tache, ...l.filter((t) => t.fait)]);
        formulaire.vider();
      },
      error: (e) => { this.envoi.set(false); this.erreur.set(messageErreurApi(e, 'La tâche n\'a pas pu être ajoutée.')); },
    });
  }

  cocher(t: TacheBureau, fait: boolean, champ?: HTMLInputElement): void {
    this.service.cocherTache(t.id, fait).subscribe({
      next: (r) => this.taches.update((l) => remplacer(l, r.tache)),
      error: (e) => { if (champ) champ.checked = !fait; this.notifications.erreur(messageErreurApi(e, 'La tâche n\'a pas pu être modifiée.')); },
    });
  }

  supprimer(t: TacheBureau): void {
    this.service.supprimerTache(t.id).subscribe({
      next: (r) => { this.taches.update((l) => l.filter((x) => x.id !== t.id)); this.notifications.succes(r.message); },
      error: (e) => this.notifications.erreur(messageErreurApi(e, 'La tâche n\'a pas pu être supprimée.')),
    });
  }
}

/** Lot 8.3 : page « Tâches » (mes tâches par défaut, ou toute l'équipe) */
@Component({
  selector: 'app-taches-bureau',
  imports: [TPipe, FormsModule, OngletsBureau, ListeTaches, FormulaireTache],
  template: `
    <h2 class="gs-titre-page">{{ 'Bureau' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Ce que chacun doit faire, avec les échéances. Chaque matin, un email rappelle à chacun ses tâches du jour et en retard.' | t }}</p>
    <app-onglets-bureau />

    @if (auth.peutAgir('bureau_gerer') && moi() !== null) {
      <div class="gs-carte p-3 mb-3">
        <app-formulaire-tache #formulaire prefixe="tl" [equipe]="equipe()" [moi]="moi()" [envoi]="envoi()" [erreur]="erreur()"
          (enregistrer)="ajouter($event, formulaire)" />
      </div>
    }

    <div class="filtres mb-3">
      <div class="gs-choix" role="radiogroup" [attr.aria-label]="'Pour qui' | t">
        <input type="radio" name="qui" id="qui-moi" [checked]="qui() === 'moi'" (change)="changerQui('moi')"><label for="qui-moi">{{ 'Mes tâches' | t }}</label>
        <input type="radio" name="qui" id="qui-equipe" [checked]="qui() === ''" (change)="changerQui('')"><label for="qui-equipe">{{ 'Toute l\\'équipe' | t }}</label>
      </div>
      <div class="gs-choix" role="radiogroup" [attr.aria-label]="'État' | t">
        <input type="radio" name="etat" id="etat-a-faire" [checked]="etat() === 'a_faire'" (change)="changerEtat('a_faire')"><label for="etat-a-faire">{{ 'À faire' | t }}</label>
        <input type="radio" name="etat" id="etat-fait" [checked]="etat() === 'fait'" (change)="changerEtat('fait')"><label for="etat-fait">{{ 'Faites' | t }}</label>
      </div>
    </div>

    @if (chargement()) {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
    } @else if (taches().length) {
      <app-liste-taches [taches]="taches()" [moi]="moi()" [avecDossier]="true" (cocher)="cocher($event.tache, $event.fait, $event.champ)" (supprimer)="supprimer($event)" />
    } @else {
      <div class="gs-carte gs-vide">
        <i class="ri-checkbox-circle-line" aria-hidden="true"></i>
        <p class="mb-0">{{ (etat() === 'fait' ? 'Aucune tâche faite pour le moment.' : 'Rien à faire pour le moment.') | t }}</p>
      </div>
    }
  `,
  styles: `
    .filtres { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .6rem; }
  `,
})
export class TachesBureau implements OnInit {
  private service = inject(BureauService);
  private notifications = inject(NotificationService);
  readonly auth = inject(AuthService);

  readonly chargement = signal(true);
  readonly taches = signal<TacheBureau[]>([]);
  readonly equipe = signal<MembreEquipe[]>([]);
  readonly moi = signal<number | null>(null);
  readonly qui = signal('moi');
  readonly etat = signal('a_faire');
  readonly envoi = signal(false);
  readonly erreur = signal<string | null>(null);

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement.set(true);
    this.service.taches({ assigne: this.qui(), etat: this.etat() }).subscribe({
      next: (r) => { this.taches.set(r.taches); this.equipe.set(r.equipe); this.moi.set(r.moi); this.chargement.set(false); },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'Impossible de charger les tâches.')); },
    });
  }

  changerQui(v: string): void { this.qui.set(v); this.charger(); }
  changerEtat(v: string): void { this.etat.set(v); this.charger(); }

  ajouter(saisie: SaisieTache, formulaire: FormulaireTache): void {
    this.envoi.set(true);
    this.erreur.set(null);
    this.service.creerTache(saisie).subscribe({
      next: (r) => {
        this.envoi.set(false);
        formulaire.vider();
        this.notifications.succes(r.message);
        this.charger();
      },
      error: (e) => { this.envoi.set(false); this.erreur.set(messageErreurApi(e, 'La tâche n\'a pas pu être ajoutée.')); },
    });
  }

  /** La tâche cochée quitte la liste « À faire » (et inversement) */
  cocher(t: TacheBureau, fait: boolean, champ?: HTMLInputElement): void {
    this.service.cocherTache(t.id, fait).subscribe({
      next: (r) => {
        this.taches.update((l) => l.filter((x) => x.id !== t.id));
        this.notifications.succes(r.message);
      },
      error: (e) => { if (champ) champ.checked = !fait; this.notifications.erreur(messageErreurApi(e, 'La tâche n\'a pas pu être modifiée.')); },
    });
  }

  supprimer(t: TacheBureau): void {
    this.service.supprimerTache(t.id).subscribe({
      next: (r) => { this.taches.update((l) => l.filter((x) => x.id !== t.id)); this.notifications.succes(r.message); },
      error: (e) => this.notifications.erreur(messageErreurApi(e, 'La tâche n\'a pas pu être supprimée.')),
    });
  }
}
