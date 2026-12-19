import { TPipe } from '../../shared/preferences/traduction';
import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EntetePublique } from '../../shared/entete-publique/entete-publique';
import { AttestationVerifiee, StageService } from '../../services/stage/stage-service';
import { ParametresService } from '../../services/parametres/parametres-service';
import { Seo } from '../../shared/seo';

/**
 * Point 5 — /verifier et /verifier/CODE : un recruteur contrôle qu'une
 * attestation de stage a bien été délivrée via la plateforme (sans voir l'évaluation).
 */
@Component({
  selector: 'app-verifier',
  imports: [TPipe, FormsModule, RouterLink, DatePipe, EntetePublique],
  template: `
    <div class="page-publique">
      <app-entete-publique />
      <main class="container py-4 py-md-5" style="max-width: 640px">
        <h1 class="gs-titre-page">{{ 'Vérifier une attestation' | t }}</h1>
        <p class="gs-sous-titre">{{ 'Attestation de stage, certificat de travail ou attestation de mission : saisissez le code imprimé en bas du document (12 caractères, par exemple ABCD-2345-EFGH).' | t }}</p>

        <form class="gs-carte p-3 p-md-4 mb-3 d-flex flex-wrap gap-2" (ngSubmit)="verifier()">
          <label class="visually-hidden" for="code">{{ 'Code de vérification' | t }}</label>
          <input id="code" name="code" class="form-control form-control-lg flex-grow-1 code" [(ngModel)]="saisie"
            [placeholder]="'ABCD-2345-EFGH' | t" maxlength="16" autocomplete="off" autocapitalize="characters" spellcheck="false">
          <button type="submit" class="btn btn-primary btn-lg" [disabled]="chargement() || !saisie.trim()">
            @if (chargement()) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> }
            {{ 'Vérifier' | t }}
          </button>
        </form>

        @if (resultat(); as r) {
        <section class="gs-carte p-3 p-md-4 valide" role="status">
          <p class="etat"><i class="ri-shield-check-fill"></i> Document authentique : {{ r.document }}</p>
          <dl class="fiche">
            <dt>{{ r.nature === 'emploi' ? 'Salarié(e)' : r.nature === 'mission' ? 'Prestataire' : 'Stagiaire' }}</dt><dd><strong>{{ r.stagiaire }}</strong></dd>
            <dt>{{ 'Entreprise' | t }}</dt><dd><a [routerLink]="['/entreprises', r.entreprise_id]">{{ r.entreprise }}</a></dd>
            <dt>{{ r.nature === 'emploi' ? 'Poste' : r.nature === 'mission' ? 'Mission' : r.type === 'alternance' ? 'Alternance' : 'Stage' }}</dt>
            <dd>{{ r.intitule }}@if (r.type_contrat) { · {{ r.type_contrat }} }</dd>
            <dt>{{ 'Période' | t }}</dt><dd>{{ 'du' | t }} {{ r.date_debut | date: 'd MMMM y' }} {{ 'au' | t }} {{ r.date_fin | date: 'd MMMM y' }}</dd>
            <dt>{{ 'Délivrée le' | t }}</dt><dd>{{ r.emise_le | date: 'd MMMM y' }}</dd>
            <dt>{{ 'Code' | t }}</dt><dd class="code">{{ r.code }}</dd>
          </dl>
          <p class="aide mb-0 mt-3">{{ 'Vérifiez que ces informations correspondent au document qui vous a été remis.' | t }}</p>
        </section>
        } @else if (inconnu()) {
        <section class="gs-carte p-3 p-md-4 invalide" role="alert">
          <p class="etat mb-1"><i class="ri-error-warning-fill"></i> {{ 'Aucun document ne correspond à ce code' | t }}</p>
          <p class="mb-0">{{ 'Vérifiez la saisie. Si le code est exact, le document n\\'a pas été délivré par' | t }} {{ parametres.p().nom_plateforme }}.</p>
        </section>
        }
      </main>
    </div>
  `,
  styles: `
    .code { font-family: var(--nj-police-titre); font-variant-numeric: tabular-nums; letter-spacing: .08em; text-transform: uppercase; }
    .etat { font-weight: 700; font-size: 1.1rem; display: flex; gap: .4rem; align-items: center; }
    .valide { border: 1.5px solid var(--nj-succes); }
    .valide .etat { color: var(--nj-succes); }
    .invalide { border: 1.5px solid var(--nj-danger); color: var(--nj-danger); }
    .invalide p:not(.etat) { color: var(--nj-encre); }
    form .code { width: auto; min-width: 0; flex: 1 1 14rem; }
    .fiche { display: grid; grid-template-columns: 120px 1fr; gap: .45rem 1rem; margin: 0; }
    .fiche dt { color: var(--gs-texte-doux); font-weight: 400; }
    .fiche dd { margin: 0; }
    .fiche a { color: var(--nj-lien); font-weight: 700; }
    .aide { color: var(--gs-texte-doux); font-size: .88rem; }
  `,
})
export class Verifier implements OnInit {
  private route = inject(ActivatedRoute);
  private location = inject(Location);
  private stageService = inject(StageService);
  private seo = inject(Seo);
  readonly parametres = inject(ParametresService);

  saisie = '';
  readonly chargement = signal(false);
  readonly resultat = signal<AttestationVerifiee | null>(null);
  readonly inconnu = signal(false);

  ngOnInit(): void {
    const code = this.route.snapshot.paramMap.get('code') ?? '';
    this.seo.definir({
      titre: 'Vérifier une attestation',
      description: 'Contrôlez en ligne l’authenticité d’une attestation de stage, d’un certificat de travail ou d’une attestation de mission délivrés sur la plateforme.',
      chemin: '/verifier',
      indexable: !code, // les pages de résultat ne sont pas indexées
    }, this.parametres.p().nom_plateforme);
    if (code) {
      this.saisie = code;
      this.verifier(false);
    }
  }

  verifier(majAdresse = true): void {
    const code = this.saisie.trim().toUpperCase();
    if (!code) return;
    this.chargement.set(true);
    this.resultat.set(null);
    this.inconnu.set(false);
    // Adresse partageable, sans recharger la page
    if (majAdresse) this.location.replaceState(`/verifier/${encodeURIComponent(code)}`);
    this.stageService.verifier(code).subscribe({
      next: (r) => { this.resultat.set(r); this.chargement.set(false); },
      error: () => { this.inconnu.set(true); this.chargement.set(false); },
    });
  }
}
