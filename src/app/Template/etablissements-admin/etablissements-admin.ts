import { Component, inject, OnInit, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { TPipe } from '../../shared/preferences/traduction';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { Etablissement, ImpactService, SaisieEtablissement, TYPES_ETABLISSEMENT } from '../../services/impact/impact-service';

/** Lot 12 : l'admin crée les établissements, donne le code (étudiants) et le lien d'espace (établissement) */
@Component({
  selector: 'app-etablissements-admin',
  imports: [TPipe, FormsModule],
  template: `
    <h2 class="gs-titre-page">{{ 'Établissements' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Écoles, universités et centres de formation. Les étudiants se rattachent avec le code ; l\\'établissement suit leurs résultats en chiffres avec son lien.' | t }}</p>

    <form class="gs-carte p-3 mb-3" (ngSubmit)="creer()" data-test="form-etablissement">
      <h3 class="titre-bloc">{{ 'Nouvel établissement' | t }}</h3>
      <div class="row g-2">
        <div class="col-md-5"><label class="form-label fw-semibold" for="e-nom">{{ 'Nom' | t }}</label>
          <input id="e-nom" class="form-control" name="nom" [(ngModel)]="saisie.nom" maxlength="150" required></div>
        <div class="col-6 col-md-3"><label class="form-label fw-semibold" for="e-type">{{ 'Type' | t }}</label>
          <select id="e-type" class="form-select" name="type" [(ngModel)]="saisie.type">
            @for (t of TYPES; track t.valeur) { <option [value]="t.valeur">{{ t.libelle | t }}</option> }
          </select></div>
        <div class="col-6 col-md-4"><label class="form-label fw-semibold" for="e-ville">{{ 'Ville' | t }}</label>
          <input id="e-ville" class="form-control" name="ville" [(ngModel)]="saisie.ville" maxlength="80"></div>
        <div class="col-6 col-md-4"><label class="form-label fw-semibold" for="e-pays">{{ 'Pays' | t }}</label>
          <input id="e-pays" class="form-control" name="pays" [(ngModel)]="saisie.pays" maxlength="80"></div>
        <div class="col-6 col-md-5"><label class="form-label fw-semibold" for="e-email">{{ 'Email de contact' | t }} <span class="petit">{{ 'facultatif' | t }}</span></label>
          <input id="e-email" class="form-control" type="email" name="email" [(ngModel)]="saisie.email_contact" maxlength="190"></div>
      </div>
      <button class="btn btn-primary mt-3" type="submit" [disabled]="occupe() || saisie.nom.trim().length < 2">{{ 'Créer l\\'établissement' | t }}</button>
    </form>

    @if (lignes(); as l) {
      @if (l.length) {
        <div class="gs-carte table-responsive">
          <table class="table align-middle mb-0">
            <thead><tr><th>{{ 'Établissement' | t }}</th><th>{{ 'Code étudiants' | t }}</th><th>{{ 'Étudiants' | t }}</th><th>{{ 'Lien de l\\'espace' | t }}</th><th></th></tr></thead>
            <tbody>
              @for (e of l; track e.id) {
                <tr data-test="etablissement" [class.inactif]="!e.actif">
                  <td><span class="fw-bold d-block">{{ e.nom }}</span><span class="petit">{{ typeLibelle(e.type) | t }}@if (e.ville) {, {{ e.ville }}}</span></td>
                  <td><code class="code">{{ e.code }}</code></td>
                  <td>{{ e.etudiants ?? 0 }}</td>
                  <td class="liens">
                    <button class="btn btn-sm btn-outline-secondary" type="button" (click)="copier(e)"><i class="ri-file-copy-line" aria-hidden="true"></i> {{ 'Copier' | t }}</button>
                    <button class="btn btn-sm btn-link" type="button" [disabled]="occupe()" (click)="nouveauLien(e)">{{ 'Nouveau lien' | t }}</button>
                  </td>
                  <td><button class="btn btn-sm" [class.btn-outline-danger]="e.actif" [class.btn-outline-primary]="!e.actif" type="button" [disabled]="occupe()"
                    (click)="basculer(e)">{{ (e.actif ? 'Suspendre le code' : 'Réactiver le code') | t }}</button></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="petit mt-2">{{ '« Nouveau lien » remplace le lien de l\\'espace : l\\'ancien ne fonctionne plus. Suspendre le code empêche de nouveaux rattachements.' | t }}</p>
      } @else {
        <div class="gs-carte gs-vide"><i class="ri-school-line" aria-hidden="true"></i><p>{{ 'Aucun établissement pour le moment.' | t }}</p></div>
      }
    } @else {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
    }
  `,
  styles: `
    .titre-bloc { font-family: var(--nj-police-titre); font-size: 1.05rem; font-weight: 700; margin: 0 0 .7rem; }
    .petit { font-size: .84rem; color: var(--nj-encre-douce); }
    .code { font-size: .95rem; letter-spacing: .08em; color: var(--nj-encre); }
    .liens, td:last-child { white-space: nowrap; }
    tr.inactif td { opacity: .6; }
  `,
})
export class EtablissementsAdmin implements OnInit {
  private service = inject(ImpactService);
  private notifications = inject(NotificationService);
  private readonly navigateur = isPlatformBrowser(inject(PLATFORM_ID));

  readonly TYPES = TYPES_ETABLISSEMENT;
  readonly lignes = signal<Etablissement[] | null>(null);
  readonly occupe = signal(false);
  saisie: SaisieEtablissement = this.saisieVide();

  ngOnInit(): void {
    this.charger();
  }

  private charger(): void {
    this.service.liste().subscribe({
      next: (r) => this.lignes.set(r.lignes),
      error: (e) => this.notifications.erreur(messageErreurApi(e, 'Impossible de charger la liste.')),
    });
  }

  creer(): void {
    const s: SaisieEtablissement = { ...this.saisie, ville: this.saisie.ville?.trim() || null, pays: this.saisie.pays?.trim() || null,
      email_contact: this.saisie.email_contact?.trim() || null };
    this.action(this.service.creer(s), () => (this.saisie = this.saisieVide()));
  }

  basculer(e: Etablissement): void {
    this.action(this.service.modifier(e.id, { actif: !e.actif }));
  }

  nouveauLien(e: Etablissement): void {
    this.action(this.service.nouveauLien(e.id));
  }

  copier(e: Etablissement): void {
    if (!this.navigateur) return;
    navigator.clipboard?.writeText(`${location.origin}/etablissement/${e.jeton_espace}`).then(
      () => this.notifications.succes('Lien de l\'espace copié.'),
      () => this.notifications.erreur('Le lien n\'a pas pu être copié.'),
    );
  }

  typeLibelle(t: string): string {
    return TYPES_ETABLISSEMENT.find((x) => x.valeur === t)?.libelle ?? t;
  }

  private action(requete: Observable<{ message: string }>, apres?: () => void): void {
    this.occupe.set(true);
    requete.subscribe({
      next: (r) => { this.occupe.set(false); this.notifications.succes(r.message); apres?.(); this.charger(); },
      error: (err) => { this.occupe.set(false); this.notifications.erreur(messageErreurApi(err, 'L\'action n\'a pas pu être enregistrée.')); },
    });
  }

  private saisieVide(): SaisieEtablissement {
    return { nom: '', type: 'universite', ville: null, pays: null, email_contact: null };
  }
}
