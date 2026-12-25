import { Component, computed, effect, inject, LOCALE_ID, OnInit, signal, untracked } from '@angular/core';
import { formatDate } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { messageErreurApi } from '../../shared/statut-candidature';
import { AbsenceBureau, BureauService, MembreEquipe, TableauBureau } from '../../services/bureau/bureau-service';
import { OngletsBureau } from './bureau-commun';

/**
 * Lot 9 : onglet « Équipe » du Bureau.
 * Tableau du patron (droit « membres ») : charge de chacun, retards, dépendance.
 * Absences (tout le monde) : chacun déclare les siennes, avec un remplaçant.
 */
@Component({
  selector: 'app-equipe-bureau',
  imports: [TPipe, FormsModule, RouterLink, OngletsBureau, Confirmation],
  template: `
    <h2 class="gs-titre-page">{{ 'Bureau' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Qui fait quoi, qui est absent, et si le bureau dépend trop d\\'une seule personne.' | t }}</p>
    <app-onglets-bureau />

    @if (voitTableau()) {
      <section class="mb-4" aria-labelledby="titre-charge">
        <h3 id="titre-charge" class="titre-section">{{ 'Charge de l\\'équipe' | t }}</h3>
        @if (tableau(); as tb) {
          <div class="alerte mb-3" [class]="'alerte ' + tb.dependance.niveau" data-test="dependance">
            <i [class]="iconeDependance(tb.dependance.niveau)" aria-hidden="true"></i>
            <div>
              @switch (tb.dependance.niveau) {
                @case ('fort') {
                  <p class="fw-bold mb-1">{{ 'Le bureau dépend trop de {nom}' | t: { nom: tb.dependance.personne?.nom ?? '' } }}</p>
                  <p class="mb-0">{{ '{p} % des dossiers et tâches en cours reposent sur cette personne. Si elle part ou tombe malade, le travail s\\'arrête. Confiez une partie de ses dossiers à d\\'autres.' | t: { p: tb.dependance.score ?? 0 } }}</p>
                }
                @case ('moyen') {
                  <p class="fw-bold mb-1">{{ '{nom} porte une grosse part du travail' | t: { nom: tb.dependance.personne?.nom ?? '' } }}</p>
                  <p class="mb-0">{{ '{p} % des dossiers et tâches en cours. Pensez à partager ses dossiers.' | t: { p: tb.dependance.score ?? 0 } }}</p>
                }
                @case ('faible') { <p class="mb-0">{{ 'Le travail est bien réparti dans l\\'équipe.' | t }}</p> }
                @case ('peu') { <p class="mb-0">{{ 'Pas encore assez de dossiers et de tâches en cours pour mesurer la répartition.' | t }}</p> }
                @default {
                  <p class="mb-0">{{ 'Personne d\\'autre dans l\\'équipe pour le moment.' | t }}
                    <a routerLink="/entreprisedashboard/membres">{{ 'Inviter des collègues' | t }}</a></p>
                }
              }
              @if ((tb.dependance.niveau === 'fort' || tb.dependance.niveau === 'moyen') && tb.dependance.clients_seul > 0) {
                <p class="mb-0 mt-1">{{ 'Clients suivis par elle seulement : {n}.' | t: { n: tb.dependance.clients_seul } }}</p>
              }
            </div>
          </div>

          <div class="totaux mb-3">
            <div class="gs-carte gs-stat">
              <span class="icone"><i class="ri-folder-2-line" aria-hidden="true"></i></span>
              <div><div class="valeur">{{ tb.totaux.dossiers_en_cours }}</div><div class="libelle">{{ 'Dossiers en cours' | t }}</div>
                @if (tb.totaux.dossiers_en_retard) { <div class="retard">{{ 'En retard : {n}' | t: { n: tb.totaux.dossiers_en_retard } }}</div> }</div>
            </div>
            <div class="gs-carte gs-stat">
              <span class="icone"><i class="ri-checkbox-circle-line" aria-hidden="true"></i></span>
              <div><div class="valeur">{{ tb.totaux.taches_a_faire }}</div><div class="libelle">{{ 'Tâches à faire' | t }}</div>
                @if (tb.totaux.taches_en_retard) { <div class="retard">{{ 'En retard : {n}' | t: { n: tb.totaux.taches_en_retard } }}</div> }</div>
            </div>
            <div class="gs-carte gs-stat">
              <span class="icone attente"><i class="ri-user-unfollow-line" aria-hidden="true"></i></span>
              <div><div class="valeur">{{ tb.totaux.dossiers_sans_responsable + tb.totaux.taches_sans_personne }}</div><div class="libelle">{{ 'Sans personne en charge' | t }}</div></div>
            </div>
            <div class="gs-carte gs-stat">
              <span class="icone"><i class="ri-calendar-close-line" aria-hidden="true"></i></span>
              <div><div class="valeur">{{ tb.totaux.absents_aujourdhui }}</div><div class="libelle">{{ 'Absents aujourd\\'hui' | t }}</div></div>
            </div>
          </div>

          <div class="gs-carte table-responsive">
            <table class="table mb-0 align-middle" data-test="tableau-equipe">
              <caption class="visually-hidden">{{ 'Charge de chaque personne' | t }}</caption>
              <thead><tr>
                <th scope="col">{{ 'Personne' | t }}</th>
                <th scope="col" class="text-end">{{ 'Dossiers' | t }}</th>
                <th scope="col" class="text-end">{{ 'Tâches' | t }}</th>
                <th scope="col" class="text-end">{{ 'En retard' | t }}</th>
                <th scope="col" class="part-col">{{ 'Part du travail' | t }}</th>
              </tr></thead>
              <tbody>
                @for (p of tb.personnes; track p.id) {
                  <tr data-test="personne">
                    <th scope="row">
                      <span class="nom">{{ p.nom }}</span> <span class="role">{{ p.role | t }}</span>
                      @if (p.absence) {
                        <span class="absence"><i class="ri-calendar-close-line" aria-hidden="true"></i>
                          {{ 'Absence du {du} au {au}' | t: { du: date(p.absence.du), au: date(p.absence.au) } }}</span>
                      }
                    </th>
                    <td class="text-end chiffre">{{ p.dossiers_en_cours }}</td>
                    <td class="text-end chiffre">{{ p.taches_a_faire }}</td>
                    <td class="text-end chiffre" [class.retard]="p.dossiers_en_retard + p.taches_en_retard > 0">{{ p.dossiers_en_retard + p.taches_en_retard }}</td>
                    <td class="part-col">
                      <div class="part"><span class="barre" aria-hidden="true"><span [style.width.%]="p.part"></span></span><span class="chiffre">{{ p.part }} %</span></div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="gs-carte p-4 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
        }
      </section>
    }

    <section aria-labelledby="titre-absences">
      <h3 id="titre-absences" class="titre-section">{{ 'Absences' | t }}</h3>

      @if (auth.peutAgir('bureau') && moi() !== null) {
        <form class="gs-carte p-3 mb-3" (ngSubmit)="declarer()" data-test="form-absence">
          <div class="row g-2">
            @if (pourTous()) {
              <div class="col-md-4">
                <label class="form-label" for="abs-personne">{{ 'Qui est absent' | t }}</label>
                <select id="abs-personne" class="form-select" name="personne" [ngModel]="personne()" (ngModelChange)="changerPersonne(+$event)">
                  @for (p of equipe(); track p.id) { <option [ngValue]="p.id">{{ p.id === moi() ? ('Moi' | t) : p.nom }}</option> }
                </select>
              </div>
            }
            <div class="col-6 col-md-4">
              <label class="form-label" for="abs-du">{{ 'Du' | t }}</label>
              <input id="abs-du" type="date" class="form-control" name="du" [(ngModel)]="du" required>
            </div>
            <div class="col-6 col-md-4">
              <label class="form-label" for="abs-au">{{ 'Au (inclus)' | t }}</label>
              <input id="abs-au" type="date" class="form-control" name="au" [(ngModel)]="au" [min]="du" required>
            </div>
            <div class="col-md-4">
              <label class="form-label" for="abs-motif">{{ 'Motif' | t }}</label>
              <select id="abs-motif" class="form-select" name="motif" [(ngModel)]="motif">
                @for (m of listeMotifs(); track m.valeur) { <option [value]="m.valeur">{{ m.libelle | t }}</option> }
              </select>
            </div>
            <div class="col-md-4">
              <label class="form-label" for="abs-remplacant">{{ 'Qui la remplace' | t }}</label>
              <select id="abs-remplacant" class="form-select" name="remplacant" [(ngModel)]="remplacant">
                <option [ngValue]="null">{{ 'Pas de remplacement' | t }}</option>
                @for (p of remplacants(); track p.id) { <option [ngValue]="p.id">{{ p.nom }}</option> }
              </select>
            </div>
            <div class="col-md-4">
              <label class="form-label" for="abs-note">{{ 'Note (facultatif)' | t }}</label>
              <input id="abs-note" type="text" class="form-control" name="note" [(ngModel)]="note" maxlength="200">
            </div>
          </div>
          <p class="aide mt-2 mb-2">{{ 'Pendant l\\'absence, le rappel du matin des tâches va à la personne qui remplace.' | t }}</p>
          @if (erreur()) { <p class="text-danger small mb-2" role="alert">{{ erreur()! | t }}</p> }
          <button type="submit" class="btn btn-primary" [disabled]="envoi() || !du || !au">
            @if (envoi()) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> }
            {{ 'Enregistrer l\\'absence' | t }}</button>
        </form>
      }

      @if (chargement()) {
        <div class="gs-carte p-4 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
      } @else if (visibles().length) {
        <ul class="absences">
          @for (a of visibles(); track a.id) {
            <li data-test="absence" [class.passee]="a.passee">
              <div class="min-w-0">
                <p class="mb-0"><span class="fw-bold">{{ a.personne.id === moi() ? ('Moi' | t) : a.personne.nom }}</span>
                  <span class="motif">{{ libelleMotif(a.motif) | t }}</span>
                  @if (a.en_cours) { <span class="badge-en-cours">{{ 'En ce moment' | t }}</span> }</p>
                <p class="meta mb-0">
                  <span><i class="ri-calendar-line" aria-hidden="true"></i>{{ periode(a) }}</span>
                  @if (a.remplacant) { <span><i class="ri-user-shared-line" aria-hidden="true"></i>{{ 'Remplacé par {nom}' | t: { nom: a.remplacant.nom } }}</span> }
                  @if (a.note) { <span class="note">{{ a.note }}</span> }
                </p>
              </div>
              @if (!a.passee && peutAnnuler(a)) {
                <button type="button" class="btn btn-light border btn-sm" (click)="aAnnuler.set(a)">{{ 'Annuler' | t }}</button>
              }
            </li>
          }
        </ul>
        @if (nombrePassees()) {
          <button type="button" class="btn btn-link btn-sm p-0 mt-2" (click)="voirPassees.set(!voirPassees())">
            {{ (voirPassees() ? 'Masquer les absences passées' : 'Voir les absences passées') | t }} ({{ nombrePassees() }})</button>
        }
      } @else {
        <div class="gs-carte gs-vide">
          <i class="ri-calendar-check-line" aria-hidden="true"></i>
          <p class="mb-0">{{ 'Aucune absence prévue.' | t }}</p>
        </div>
      }
    </section>

    <app-confirmation [ouvert]="!!aAnnuler()" titre="Annuler cette absence ?" [message]="messageAnnulation()" libelleConfirmer="Annuler l'absence"
      [danger]="true" [enCours]="annulation()" (confirmer)="annuler()" (annuler)="aAnnuler.set(null)" />
  `,
  styles: `
    .titre-section { font-family: var(--nj-police-titre); font-size: 1.2rem; font-weight: 700; margin: 0 0 .7rem; }
    .alerte { display: flex; gap: .8rem; align-items: flex-start; padding: .9rem 1rem; border-radius: 12px; border: 1px solid var(--nj-bordure); }
    .alerte > i { font-size: 1.4rem; line-height: 1; margin-top: .1rem; }
    .alerte.fort { background: var(--nj-danger-fond); border-color: var(--nj-danger); }
    .alerte.fort > i { color: var(--nj-danger); }
    .alerte.moyen { background: var(--nj-attente-fond); }
    .alerte.faible { background: var(--nj-succes-fond); }
    .alerte.faible > i { color: var(--nj-succes); }
    .alerte.peu, .alerte.seul { background: var(--nj-info-fond); }
    .alerte a { color: var(--nj-lien); }
    .totaux { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: .7rem; }
    .retard { color: var(--nj-danger); font-weight: 600; font-size: .85rem; }
    th[scope=row] { font-weight: 400; }
    .nom { font-weight: 700; }
    .nom, .role { display: block; }
    .role { color: var(--nj-encre-douce); font-size: .85rem; }
    .absence { display: flex; align-items: center; gap: .3rem; font-size: .82rem; color: var(--nj-encre-douce); }
    .chiffre { font-variant-numeric: tabular-nums; }
    .part-col { min-width: 150px; }
    .part { display: flex; align-items: center; gap: .5rem; }
    .barre { flex: 1; height: 8px; border-radius: 4px; background: var(--nj-surface-douce); overflow: hidden; }
    .barre span { display: block; height: 100%; border-radius: 4px; background: var(--nj-marque); }
    .aide { font-size: .88rem; color: var(--nj-encre-douce); }
    .absences { list-style: none; padding: 0; margin: 0; display: grid; gap: .45rem; }
    .absences li { display: flex; justify-content: space-between; align-items: center; gap: .8rem; border: 1px solid var(--nj-bordure);
                   border-radius: 12px; padding: .65rem .9rem; background: var(--nj-surface); }
    .absences li.passee { opacity: .75; }
    .motif { color: var(--nj-encre-douce); margin-left: .4rem; }
    .badge-en-cours { display: inline-block; margin-left: .4rem; font-size: .78rem; font-weight: 600; padding: .1rem .55rem; border-radius: 999px;
                      background: var(--nj-attente-fond); color: var(--nj-encre); }
    .meta { display: flex; flex-wrap: wrap; gap: .1rem 1rem; font-size: .87rem; color: var(--nj-encre-douce); }
    .meta i { margin-right: .3rem; }
    .note { font-style: italic; overflow-wrap: anywhere; }
    .min-w-0 { min-width: 0; }
    @media (max-width: 575.98px) {
      .totaux .gs-stat { gap: .6rem; padding: .75rem; }
      .totaux .icone { display: none; }
      th[scope=row] { min-width: 8.5rem; }
      .part-col { min-width: 0; }
      .barre { display: none; }
    }
  `,
})
export class EquipeBureau implements OnInit {
  private service = inject(BureauService);
  private notifications = inject(NotificationService);
  private readonly locale = inject(LOCALE_ID);
  readonly auth = inject(AuthService);

  readonly tableau = signal<TableauBureau | null>(null);
  readonly chargement = signal(true);
  readonly absences = signal<AbsenceBureau[]>([]);
  readonly motifs = signal<Record<string, string>>({});
  readonly equipe = signal<MembreEquipe[]>([]);
  readonly moi = signal<number | null>(null);
  readonly pourTous = signal(false);
  readonly voirPassees = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal<string | null>(null);
  readonly aAnnuler = signal<AbsenceBureau | null>(null);
  readonly annulation = signal(false);

  readonly personne = signal<number | null>(null);
  du = '';
  au = '';
  motif = 'conge';
  remplacant: number | null = null;
  note = '';

  readonly listeMotifs = computed(() => Object.entries(this.motifs()).map(([valeur, libelle]) => ({ valeur, libelle })));
  readonly remplacants = computed(() => this.equipe().filter((p) => p.id !== this.personne()));
  readonly visibles = computed(() => this.absences().filter((a) => this.voirPassees() || !a.passee));
  readonly nombrePassees = computed(() => this.absences().filter((a) => a.passee).length);
  /** Tableau du patron : droit « membres », une fois les droits connus */
  readonly voitTableau = computed(() => !!this.auth.droits() && this.auth.peut('membres'));

  constructor() {
    effect(() => {
      if (this.voitTableau() && !untracked(this.tableau)) untracked(() => this.chargerTableau());
    });
  }

  ngOnInit(): void {
    this.chargerAbsences();
  }

  chargerTableau(): void {
    this.service.tableau().subscribe({
      next: (t) => this.tableau.set(t),
      error: (e) => this.notifications.erreur(messageErreurApi(e, 'Impossible de charger la charge de l\'équipe.')),
    });
  }

  chargerAbsences(): void {
    this.service.absences().subscribe({
      next: (r) => {
        this.absences.set(r.absences);
        this.motifs.set(r.motifs);
        this.equipe.set(r.equipe);
        this.pourTous.set(r.pour_tous);
        if (this.personne() === null) this.personne.set(r.moi);
        this.moi.set(r.moi);
        this.chargement.set(false);
      },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'Impossible de charger les absences.')); },
    });
  }

  changerPersonne(id: number): void {
    this.personne.set(id);
    if (this.remplacant === id) this.remplacant = null;
  }

  declarer(): void {
    if (this.envoi() || !this.du || !this.au) return;
    this.envoi.set(true);
    this.erreur.set(null);
    const personne = this.personne();
    this.service.declarerAbsence({
      ...(personne !== null && personne !== this.moi() ? { user_id: personne } : {}),
      du: this.du, au: this.au, motif: this.motif, note: this.note.trim() || null, remplacant_id: this.remplacant,
    }).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.notifications.succes(r.message);
        this.du = ''; this.au = ''; this.note = ''; this.remplacant = null;
        this.chargerAbsences();
        if (this.tableau()) this.chargerTableau();
      },
      error: (e) => { this.envoi.set(false); this.erreur.set(messageErreurApi(e, 'L\'absence n\'a pas pu être enregistrée.')); },
    });
  }

  peutAnnuler(a: AbsenceBureau): boolean {
    return this.auth.peutAgir('bureau') && (a.personne.id === this.moi() || this.pourTous());
  }

  annuler(): void {
    const a = this.aAnnuler();
    if (!a) return;
    this.annulation.set(true);
    this.service.annulerAbsence(a.id).subscribe({
      next: (r) => {
        this.annulation.set(false);
        this.aAnnuler.set(null);
        this.absences.update((l) => l.filter((x) => x.id !== a.id));
        this.notifications.succes(r.message);
        if (this.tableau()) this.chargerTableau();
      },
      error: (e) => { this.annulation.set(false); this.aAnnuler.set(null); this.notifications.erreur(messageErreurApi(e, 'L\'absence n\'a pas pu être annulée.')); },
    });
  }

  messageAnnulation(): string {
    const a = this.aAnnuler();
    return a ? `${a.personne.nom} : ${this.periode(a)}` : '';
  }

  libelleMotif(m: string): string {
    return this.motifs()[m] ?? m;
  }

  iconeDependance(niveau: string): string {
    return niveau === 'fort' ? 'ri-error-warning-line' : niveau === 'moyen' ? 'ri-scales-3-line' : niveau === 'faible' ? 'ri-checkbox-circle-line' : 'ri-information-line';
  }

  periode(a: AbsenceBureau): string {
    return a.du === a.au ? this.date(a.du) : `${this.date(a.du)} – ${this.date(a.au)}`;
  }

  date(d: string): string {
    return formatDate(d, 'd MMM y', this.locale);
  }
}
