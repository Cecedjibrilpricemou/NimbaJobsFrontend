import { Component, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { BureauService, ClientBureau, SaisieClient } from '../../services/bureau/bureau-service';
import { OngletsBureau } from './bureau-commun';

/** Formulaire client partagé entre la liste (ajout) et la fiche (modification) */
@Component({
  selector: 'app-formulaire-client',
  imports: [TPipe, FormsModule],
  template: `
    <form (ngSubmit)="valider()" data-test="formulaire-client">
      <div class="row g-3">
        <div class="col-md-7">
          <label for="c-nom" class="form-label fw-semibold">{{ 'Nom' | t }} *</label>
          <input id="c-nom" name="nom" class="form-control" maxlength="150" required [(ngModel)]="saisie.nom" [placeholder]="'Ex : Boutique Kaloum, Mariama Bah' | t">
        </div>
        <div class="col-md-5">
          <span class="form-label fw-semibold d-block" id="c-type">{{ 'Type' | t }}</span>
          <div class="gs-choix" role="radiogroup" aria-labelledby="c-type">
            <input type="radio" id="c-personne" name="type" value="personne" [(ngModel)]="saisie.type"><label for="c-personne">{{ 'Personne' | t }}</label>
            <input type="radio" id="c-entreprise" name="type" value="entreprise" [(ngModel)]="saisie.type"><label for="c-entreprise">{{ 'Entreprise' | t }}</label>
          </div>
        </div>
        <div class="col-md-6">
          <label for="c-tel" class="form-label fw-semibold">{{ 'Téléphone' | t }}</label>
          <input id="c-tel" name="telephone" class="form-control" maxlength="30" inputmode="tel" [(ngModel)]="saisie.telephone" [placeholder]="'Ex : +224 620 00 00 00' | t">
        </div>
        <div class="col-md-6">
          <label for="c-email" class="form-label fw-semibold">{{ 'Email' | t }}</label>
          <input id="c-email" name="email" type="email" class="form-control" maxlength="150" [(ngModel)]="saisie.email">
        </div>
        <div class="col-12">
          <label for="c-adresse" class="form-label fw-semibold">{{ 'Adresse' | t }}</label>
          <input id="c-adresse" name="adresse" class="form-control" maxlength="255" [(ngModel)]="saisie.adresse">
        </div>
        <div class="col-12">
          <label for="c-note" class="form-label fw-semibold">{{ 'Note' | t }}</label>
          <textarea id="c-note" name="note" class="form-control" rows="2" maxlength="2000" [(ngModel)]="saisie.note"
            [placeholder]="'Visible seulement par votre équipe' | t"></textarea>
        </div>
      </div>
      @if (erreur()) { <p class="text-danger small mt-2 mb-0" role="alert">{{ erreur()! | t }}</p> }
      <div class="d-flex justify-content-end gap-2 mt-3">
        <button type="button" class="btn btn-light border" (click)="annuler.emit()">{{ 'Annuler' | t }}</button>
        <button type="submit" class="btn btn-primary" [disabled]="!saisie.nom?.trim() || envoi()">{{ 'Enregistrer' | t }}</button>
      </div>
    </form>
  `,
})
export class FormulaireClient implements OnInit {
  readonly initial = input<SaisieClient | null>(null);
  readonly envoi = input(false);
  readonly erreur = input<string | null>(null);
  readonly enregistrer = output<SaisieClient>();
  readonly annuler = output<void>();
  saisie: SaisieClient = { nom: '', type: 'personne' };

  ngOnInit(): void {
    const i = this.initial();
    if (i) this.saisie = { ...i };
  }

  valider(): void {
    const s = this.saisie;
    this.enregistrer.emit({ nom: s.nom?.trim(), type: s.type, telephone: s.telephone?.trim() || null, email: s.email?.trim() || null,
      adresse: s.adresse?.trim() || null, note: s.note?.trim() || null });
  }
}

/** Lot 8.1 « NimbaJobs Bureau » : clients (ils n'ont pas de compte et ne se connectent pas) */
@Component({
  selector: 'app-clients-bureau',
  imports: [TPipe, FormsModule, RouterLink, OngletsBureau, FormulaireClient],
  template: `
    <h2 class="gs-titre-page">{{ 'Bureau' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Vos clients n\\'ont pas de compte : vous gardez leurs coordonnées et leurs dossiers pour votre équipe.' | t }}</p>
    <app-onglets-bureau />

    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div>
        <label class="visually-hidden" for="recherche-client">{{ 'Rechercher' | t }}</label>
        <input id="recherche-client" type="search" class="form-control" [placeholder]="'Nom, téléphone ou email' | t" [ngModel]="q()" (ngModelChange)="rechercher($event)">
      </div>
      @if (auth.peutAgir('bureau_gerer') && !ajout()) {
        <button type="button" class="btn btn-primary" (click)="ajout.set(true)"><i class="ri-user-add-line me-1" aria-hidden="true"></i>{{ 'Nouveau client' | t }}</button>
      }
    </div>

    @if (ajout()) {
      <section class="gs-carte p-3 p-md-4 mb-3">
        <h3 class="h6 fw-semibold mb-3">{{ 'Nouveau client' | t }}</h3>
        <app-formulaire-client [envoi]="envoi()" [erreur]="erreur()" (enregistrer)="creer($event)" (annuler)="ajout.set(false)" />
      </section>
    }

    @if (chargement()) {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [aria-label]="'Chargement' | t"></span></div>
    } @else if (clients().length) {
      <ul class="clients">
        @for (c of clients(); track c.id) {
          <li data-test="client">
            <i [class]="c.type === 'entreprise' ? 'ri-building-line icone' : 'ri-user-line icone'" aria-hidden="true"></i>
            <div class="min-w-0">
              <a class="nom" [routerLink]="['/entreprisedashboard/bureau/clients', c.id]">{{ c.nom }}</a>
              <p class="meta">@if (c.telephone) { <span>{{ c.telephone }}</span> }@if (c.email) { <span>{{ c.email }}</span> }</p>
            </div>
            <span class="compte">{{ (c.dossiers_en_cours_count ?? 0) > 0 ? ('{n} en cours' | t: { n: c.dossiers_en_cours_count ?? 0 }) : '' }}</span>
          </li>
        }
      </ul>
    } @else {
      <div class="gs-carte gs-vide">
        <i class="ri-contacts-book-2-line" aria-hidden="true"></i>
        <p class="mb-0">{{ (q().trim() ? 'Aucun client ne correspond à cette recherche.' : 'Aucun client pour le moment. Ajoutez vos clients pour leur ouvrir des dossiers.') | t }}</p>
      </div>
    }
  `,
  styles: `
    .clients { list-style: none; padding: 0; margin: 0; display: grid; gap: .5rem; }
    .clients li { display: flex; align-items: center; gap: .8rem; background: var(--nj-surface); border: 1px solid var(--nj-bordure); border-radius: 12px; padding: .7rem 1rem; }
    .icone { font-size: 1.3rem; color: var(--nj-encre-douce); }
    .min-w-0 { min-width: 0; flex: 1; }
    .nom { font-weight: 700; color: var(--nj-encre); text-decoration: none; overflow-wrap: anywhere; }
    .nom:hover { color: var(--nj-lien); text-decoration: underline; }
    .meta { margin: 0; font-size: .88rem; color: var(--nj-encre-douce); display: flex; flex-wrap: wrap; gap: 0 1rem; overflow-wrap: anywhere; }
    .compte { font-size: .85rem; color: var(--nj-encre-douce); white-space: nowrap; }
    input[type=search] { min-width: 16rem; }
  `,
})
export class ClientsBureau implements OnInit {
  private service = inject(BureauService);
  private notifications = inject(NotificationService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  readonly auth = inject(AuthService);

  readonly chargement = signal(true);
  readonly clients = signal<ClientBureau[]>([]);
  readonly q = signal('');
  readonly ajout = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal<string | null>(null);
  private minuteur?: ReturnType<typeof setTimeout>;

  ngOnInit(): void {
    this.charger();
    if (this.route.snapshot.queryParamMap.get('nouveau') && this.auth.peutAgir('bureau_gerer')) this.ajout.set(true);
  }

  charger(): void {
    this.service.clients(this.q().trim()).subscribe({
      next: (r) => { this.clients.set(r.clients); this.chargement.set(false); },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'Impossible de charger les clients.')); },
    });
  }

  rechercher(texte: string): void {
    this.q.set(texte);
    clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => this.charger(), 300);
  }

  creer(saisie: SaisieClient): void {
    this.envoi.set(true);
    this.erreur.set(null);
    this.service.creerClient(saisie).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.ajout.set(false);
        this.notifications.succes(r.message);
        this.router.navigate(['/entreprisedashboard/bureau/clients', r.client.id]);
      },
      error: (e) => { this.envoi.set(false); this.erreur.set(messageErreurApi(e, 'Le client n\'a pas pu être ajouté.')); },
    });
  }
}

