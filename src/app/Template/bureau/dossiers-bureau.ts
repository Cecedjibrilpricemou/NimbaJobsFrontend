import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { BureauService, ClientBureau, ContexteDossiers, DossierBureau, ReponseModeles } from '../../services/bureau/bureau-service';
import { ListeDossiers, OngletsBureau } from './bureau-commun';

/**
 * Lot 8.1 « NimbaJobs Bureau » : dossiers de l'entreprise.
 * Filtres par statut, responsable et recherche (titre ou #numéro) ; création d'un dossier.
 */
@Component({
  selector: 'app-dossiers-bureau',
  imports: [TPipe, FormsModule, DatePipe, RouterLink, OngletsBureau, ListeDossiers],
  template: `
    <h2 class="gs-titre-page">{{ 'Bureau' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Vos clients et vos dossiers au même endroit, avec un responsable et une échéance pour chacun.' | t }}</p>
    <app-onglets-bureau [dossiers]="true" />

    @if (contexte(); as c) {
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        @if (c.limite !== null) {
          <p class="mb-0" data-test="compteur-dossiers">{{ '{n} dossier(s) en cours sur {max}' | t: { n: c.en_cours, max: c.limite } }}</p>
        } @else { <span></span> }
        @if (auth.peutAgir('bureau_gerer') && !formulaire()) {
          @if (c.limite === null || c.en_cours < c.limite) {
            <button type="button" class="btn btn-primary" (click)="ouvrirFormulaire()"><i class="ri-add-line me-1" aria-hidden="true"></i>{{ 'Nouveau dossier' | t }}</button>
          } @else {
            <p class="mb-0 small">{{ 'Limite atteinte : terminez ou archivez un dossier.' | t }}
              @if (auth.peut('abonnement')) { <a routerLink="/entreprisedashboard/abonnement">{{ 'Prendre un pass pour ne plus avoir de limite' | t }}</a> }</p>
          }
        }
      </div>
    }

    @if (formulaire()) {
    <form class="gs-carte p-3 p-md-4 mb-3" (ngSubmit)="creer()" data-test="formulaire-dossier">
      <h3 class="h6 fw-semibold mb-3">{{ 'Nouveau dossier' | t }}</h3>
      <div class="row g-3">
        <div class="col-12">
          <label for="d-titre" class="form-label fw-semibold">{{ 'Titre' | t }} *</label>
          <input id="d-titre" name="titre" class="form-control" maxlength="150" required [(ngModel)]="titre" [placeholder]="'Ex : Déclaration TVA de janvier' | t">
        </div>
        <div class="col-md-6">
          <label for="d-client" class="form-label fw-semibold">{{ 'Client' | t }}</label>
          <select id="d-client" name="client" class="form-select" [(ngModel)]="clientId">
            <option [ngValue]="null">{{ 'Dossier interne (sans client)' | t }}</option>
            @for (cl of clients(); track cl.id) { <option [ngValue]="cl.id">{{ cl.nom }}</option> }
          </select>
          <div class="form-text"><a routerLink="/entreprisedashboard/bureau/clients" [queryParams]="{ nouveau: 1 }">{{ 'Ajouter un client' | t }}</a></div>
        </div>
        <div class="col-md-6">
          <label for="d-responsable" class="form-label fw-semibold">{{ 'Responsable' | t }}</label>
          <select id="d-responsable" name="responsable" class="form-select" [(ngModel)]="responsableId">
            <option [ngValue]="null">{{ 'Personne pour le moment' | t }}</option>
            @for (m of contexte()?.equipe ?? []; track m.id) { <option [ngValue]="m.id">{{ m.nom }} ({{ m.role | t }}) @if (m.absent_jusqu_au) { ({{ 'en absence jusqu\\'au {d}' | t: { d: (m.absent_jusqu_au | date: 'd MMM') } }}) }</option> }
          </select>
        </div>
        <div class="col-md-6">
          <label for="d-echeance" class="form-label fw-semibold">{{ 'Échéance' | t }}</label>
          <input id="d-echeance" name="echeance" type="date" class="form-control" [(ngModel)]="echeance">
        </div>
        <div class="col-md-6">
          <label for="d-modele" class="form-label fw-semibold">{{ 'Modèle' | t }}</label>
          <select id="d-modele" name="modele" class="form-select" [(ngModel)]="modele">
            <option [ngValue]="null">{{ 'Aucun (dossier vide)' | t }}</option>
            @if (modeles()?.peut_personnaliser && modeles()!.perso.length) {
              <optgroup [label]="'Vos modèles' | t">
                @for (m of modeles()!.perso; track m.cle) { <option [ngValue]="m.cle">{{ m.nom }}</option> }
              </optgroup>
            }
            @for (s of groupesModeles(); track s.libelle) {
              <optgroup [label]="s.libelle | t">
                @for (m of s.modeles; track m.cle) { <option [ngValue]="m.cle">{{ m.nom | t }}</option> }
              </optgroup>
            }
          </select>
          @if (modeleChoisi(); as m) { <small class="text-body-secondary" data-test="apercu-modele">{{ '{n} tâche(s) seront créées dans le dossier.' | t: { n: m.taches.length } }}</small> }
        </div>
        <div class="col-12">
          <label for="d-description" class="form-label fw-semibold">{{ 'Description' | t }}</label>
          <textarea id="d-description" name="description" class="form-control" rows="3" maxlength="5000" [(ngModel)]="description"></textarea>
        </div>
      </div>
      @if (erreur()) { <p class="text-danger small mt-2 mb-0" role="alert">{{ erreur()! | t }}</p> }
      <div class="d-flex justify-content-end gap-2 mt-3">
        <button type="button" class="btn btn-light border" (click)="formulaire.set(false)">{{ 'Annuler' | t }}</button>
        <button type="submit" class="btn btn-primary" [disabled]="!titre.trim() || envoi()">
          @if (envoi()) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> }{{ 'Créer le dossier' | t }}</button>
      </div>
    </form>
    }

    <div class="filtres mb-3">
      <div class="gs-choix" role="radiogroup" [attr.aria-label]="'Statut' | t">
        @for (f of filtresStatut; track f.valeur) {
          <input type="radio" name="filtre-statut" [id]="'fs-' + f.valeur" [checked]="statut() === f.valeur" (change)="changerStatut(f.valeur)">
          <label [for]="'fs-' + f.valeur">{{ f.libelle | t }}</label>
        }
      </div>
      <div class="d-flex flex-wrap gap-2">
        <label class="visually-hidden" for="filtre-responsable">{{ 'Responsable' | t }}</label>
        <select id="filtre-responsable" class="form-select" [ngModel]="responsable()" (ngModelChange)="changerResponsable($event)">
          <option value="">{{ 'Tous les responsables' | t }}</option>
          <option value="moi">{{ 'Mes dossiers' | t }}</option>
          @for (m of contexte()?.equipe ?? []; track m.id) { <option [value]="m.id">{{ m.nom }}</option> }
        </select>
        <label class="visually-hidden" for="recherche-dossier">{{ 'Rechercher' | t }}</label>
        <input id="recherche-dossier" type="search" class="form-control" [placeholder]="'Titre ou #numéro' | t" [ngModel]="q()" (ngModelChange)="rechercher($event)">
      </div>
    </div>

    @if (chargement()) {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [aria-label]="'Chargement' | t"></span></div>
    } @else if (dossiers().length) {
      <app-liste-dossiers [dossiers]="dossiers()" />
    } @else {
      <div class="gs-carte gs-vide">
        <i class="ri-folder-2-line" aria-hidden="true"></i>
        <p class="mb-0">{{ (filtreActif() ? 'Aucun dossier ne correspond à ces filtres.' : 'Aucun dossier pour le moment. Créez votre premier dossier pour suivre le travail de votre équipe.') | t }}</p>
      </div>
    }
  `,
  styles: `
    .filtres { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .6rem; }
    .filtres select, .filtres input[type=search] { width: auto; min-width: 12rem; }
  `,
})
export class DossiersBureau implements OnInit {
  private service = inject(BureauService);
  private notifications = inject(NotificationService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly auth = inject(AuthService);

  readonly filtresStatut = [
    { valeur: 'en_cours', libelle: 'En cours' },
    { valeur: 'termine', libelle: 'Terminés' },
    { valeur: 'archive', libelle: 'Archivés' },
    { valeur: '', libelle: 'Tous' },
  ];

  readonly chargement = signal(true);
  readonly dossiers = signal<DossierBureau[]>([]);
  readonly contexte = signal<ContexteDossiers | null>(null);
  readonly clients = signal<ClientBureau[]>([]);
  readonly statut = signal('en_cours');
  readonly responsable = signal('');
  readonly q = signal('');
  readonly filtreActif = computed(() => this.statut() !== 'en_cours' || !!this.responsable() || !!this.q().trim());

  readonly formulaire = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal<string | null>(null);
  titre = '';
  clientId: number | null = null;
  responsableId: number | null = null;
  echeance = '';
  description = '';
  modele: string | null = null;
  readonly modeles = signal<ReponseModeles | null>(null);
  readonly groupesModeles = computed(() => {
    const d = this.modeles();
    if (!d) return [];
    return Object.entries(d.secteurs).map(([cle, libelle]) => ({ libelle, modeles: d.prets.filter((m) => m.secteur === cle) }))
      .filter((s) => s.modeles.length);
  });

  modeleChoisi() {
    const d = this.modeles();
    return this.modele && d ? [...d.perso, ...d.prets].find((m) => m.cle === this.modele) ?? null : null;
  }

  private minuteur?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    this.charger(() => {
      if (params.get('nouveau') && this.auth.peutAgir('bureau_gerer')) {
        this.ouvrirFormulaire(params.get('client') ? Number(params.get('client')) : null);
      }
    });
  }

  charger(ensuite?: () => void): void {
    this.chargement.set(true);
    this.service.dossiers({ statut: this.statut(), responsable: this.responsable(), q: this.q().trim() }).subscribe({
      next: ({ dossiers, ...contexte }) => {
        this.dossiers.set(dossiers);
        this.contexte.set(contexte);
        this.chargement.set(false);
        ensuite?.();
      },
      error: (e) => {
        this.chargement.set(false);
        this.notifications.erreur(messageErreurApi(e, 'Impossible de charger les dossiers.'));
      },
    });
  }

  changerStatut(valeur: string): void {
    this.statut.set(valeur);
    this.charger();
  }

  changerResponsable(valeur: string): void {
    this.responsable.set(valeur);
    this.charger();
  }

  rechercher(texte: string): void {
    this.q.set(texte);
    clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => this.charger(), 300);
  }

  ouvrirFormulaire(clientId: number | null = null): void {
    this.titre = '';
    this.clientId = clientId;
    this.responsableId = this.contexte()?.moi ?? null;
    this.echeance = '';
    this.description = '';
    this.modele = null;
    this.erreur.set(null);
    this.formulaire.set(true);
    if (!this.modeles()) {
      this.service.modeles().subscribe({ next: (r) => this.modeles.set(r), error: () => {} });
    }
    if (!this.clients().length) {
      this.service.clients().subscribe({ next: (r) => this.clients.set(r.clients), error: () => {} });
    }
  }

  creer(): void {
    this.envoi.set(true);
    this.erreur.set(null);
    this.service.creerDossier({
      titre: this.titre.trim(), client_id: this.clientId, responsable_id: this.responsableId,
      echeance: this.echeance || null, description: this.description.trim() || null, modele: this.modele,
    }).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.formulaire.set(false);
        this.notifications.succes(r.message);
        this.router.navigate(['/entreprisedashboard/bureau/dossiers', r.dossier.id]);
      },
      error: (e) => {
        this.envoi.set(false);
        this.erreur.set(messageErreurApi(e, 'Le dossier n\'a pas pu être créé.'));
      },
    });
  }
}
