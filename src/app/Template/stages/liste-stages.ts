import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ResumeStage, STATUTS_STAGE, StageService } from '../../services/stage/stage-service';
import { infoTypeOffre } from '../../shared/type-offre';

/**
 * Points 5 et 5 bis — liste des dossiers (stage, embauche, mission).
 * Même écran pour le candidat (« Mes stages et emplois ») et l'entreprise (« Recrues ») :
 * le texte change selon data.espace de la route.
 */
@Component({
  selector: 'app-liste-stages',
  imports: [TPipe, RouterLink, DatePipe],
  template: `
    <h2 class="gs-titre-page">{{ entreprise ? 'Recrues' : 'Mes stages et emplois' }}</h2>
    <p class="gs-sous-titre">
      {{ entreprise
        ? 'Les personnes que vous avez retenues (stage, emploi, mission) : document à valider, suivi, clôture et attestation.'
        : 'Vos candidatures acceptées : document à valider, suivi, clôture et attestation vérifiable.' }}
    </p>

    @if (chargement()) {
    <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [aria-label]="'Chargement' | t"></span></div>
    } @else if (!stages().length) {
    <div class="gs-carte gs-vide">
      <i class="ri-graduation-cap-line"></i>
      @if (entreprise) {
      <p class="mb-3">{{ 'Personne pour l\\'instant. Quand vous acceptez une candidature, son dossier (convention, embauche ou mission) apparaît ici.' | t }}</p>
      <a routerLink="../listecandidature" class="btn btn-primary">{{ 'Voir les candidatures reçues' | t }}</a>
      } @else {
      <p class="mb-3">{{ 'Quand une entreprise accepte votre candidature, votre dossier (convention de stage, embauche ou mission) apparaît ici.' | t }}</p>
      <a routerLink="/dashboardetudiant/offres" class="btn btn-primary">{{ 'Trouver une offre' | t }}</a>
      }
    </div>
    } @else {
    @if (aFaire().length) {
    <p class="a-faire mb-3" role="status"><i class="ri-notification-3-line"></i>
      {{ aFaire().length }} dossier(s) attendent une action de votre part.</p>
    }
    <div class="row g-3">
      @for (s of stages(); track s.id) {
      <div class="col-md-6 col-xl-4">
        <a [routerLink]="[s.id]" class="gs-carte carte-stage h-100" [class.attente]="s.a_faire">
          <div class="d-flex flex-wrap gap-2 mb-2">
            <span [class]="infoTypeOffre(s.offre.type).badge"><i [class]="infoTypeOffre(s.offre.type).icone"></i>{{ infoTypeOffre(s.offre.type).libelle | t }}</span>
            <span [class]="statuts[s.statut].badge"><i [class]="statuts[s.statut].icone"></i>{{ statuts[s.statut].libelle | t }}</span>
          </div>
          <strong class="titre">{{ entreprise ? nom(s) : s.offre.titre }}</strong>
          <span class="meta">{{ entreprise ? s.offre.titre : s.entreprise.nom }}</span>
          @if (s.date_debut) {
          <span class="meta"><i class="ri-calendar-line"></i> {{ s.date_debut | date: 'd MMM y' }} → {{ s.date_fin ? (s.date_fin | date: 'd MMM y') : (s.type_contrat ?? 'sans date de fin') }}</span>
          }
          @if (s.a_faire) {
          <span class="action"><i class="ri-time-line" aria-hidden="true"></i> {{ s.a_faire }}</span>
          }
        </a>
      </div>
      }
    </div>
    }
  `,
  styles: `
    .carte-stage { display: flex; flex-direction: column; gap: .3rem; padding: 1rem 1.1rem; text-decoration: none; color: inherit;
                   border: 1px solid var(--gs-bordure); transition: border-color .15s; }
    .carte-stage:hover { border-color: var(--gs-texte); }
    .carte-stage.attente { border-left: 4px solid var(--nj-or); }
    .titre { color: var(--gs-primaire-texte); font-size: 1.02rem; }
    .meta { color: var(--gs-texte-doux); font-size: .88rem; display: inline-flex; gap: .3rem; align-items: center; }
    .action { margin-top: .35rem; color: var(--nj-attente); font-weight: 600; font-size: .9rem; display: inline-flex; gap: .3rem; align-items: center; }
    .a-faire { color: var(--nj-attente); background: var(--nj-attente-fond); border: 1px solid transparent; border-radius: 10px; padding: .6rem .9rem; font-size: .92rem; }
  `,
})
export class ListeStages implements OnInit {
  private stageService = inject(StageService);
  readonly entreprise = inject(ActivatedRoute).snapshot.data['espace'] === 'entreprise';

  readonly statuts = STATUTS_STAGE;
  readonly infoTypeOffre = infoTypeOffre;
  readonly chargement = signal(true);
  readonly stages = signal<ResumeStage[]>([]);
  readonly aFaire = computed(() => this.stages().filter((s) => s.a_faire));

  ngOnInit(): void {
    this.stageService.liste().subscribe({
      next: (liste) => { this.stages.set(liste); this.chargement.set(false); },
      error: () => this.chargement.set(false),
    });
  }

  nom(s: ResumeStage): string {
    return `${s.stagiaire.prenom ?? ''} ${s.stagiaire.nom ?? ''}`.trim() || 'Candidat';
  }
}
