import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { catchError, forkJoin, of } from 'rxjs';
import { TPipe } from '../../shared/preferences/traduction';
import { OffreService } from '../../services/offre/offre-service';
import { CandidatureService } from '../../services/candidature/candidature-service';
import { AuthService } from '../../services/Auth/auth-service';
import { OffreModel } from '../../models/offre/offre-model';
import { ListeOffres } from '../../shared/liste-offres/liste-offres';
import { FiltresEspaceCandidat } from '../../shared/liste-offres/filtres-offres';

/**
 * Espace candidat — « Trouver une offre » (/dashboardetudiant/offres).
 * Les mêmes offres et filtres que l'accueil, sans quitter l'espace : le menu reste
 * affiché, les offres déjà postulées sont signalées, et la recherche est gardée
 * au retour d'une offre.
 */
@Component({
  selector: 'app-offres-candidat',
  imports: [TPipe, ListeOffres],
  template: `
    <h2 class="gs-titre-page">{{ 'Trouver une offre' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Stages, emplois, alternances, missions et bourses : filtrez par type, mot-clé, pays ou télétravail.' | t }}</p>

    <app-liste-offres [offres]="offres()" [filtres]="filtres" [chargement]="chargement()" [erreur]="erreur()"
      lienOffre="/dashboardetudiant/offres" [postulees]="postulees()" (reessayer)="charger()" />
  `,
})
export class OffresCandidat implements OnInit {
  private offreService = inject(OffreService);
  private candidatureService = inject(CandidatureService);
  private auth = inject(AuthService);

  readonly filtres = inject(FiltresEspaceCandidat).pour(this.auth.session()?.email ?? '');
  readonly offres = signal<OffreModel[]>([]);
  private readonly idsPostules = signal<number[]>([]);
  readonly postulees = computed(() => new Set(this.idsPostules()));
  readonly chargement = signal(true);
  readonly erreur = signal(false);

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement.set(true);
    this.erreur.set(false);
    forkJoin({
      offres: this.offreService.getOffresAccueil(),
      // Sans la liste des candidatures, les offres restent affichées (sans le badge)
      candidatures: this.candidatureService.mesCandidatures().pipe(catchError(() => of([]))),
    }).subscribe({
      next: ({ offres, candidatures }) => {
        this.offres.set(offres);
        this.idsPostules.set(candidatures.map((c) => Number(c.offre_id)));
        this.chargement.set(false);
      },
      error: () => {
        this.erreur.set(true);
        this.chargement.set(false);
      },
    });
  }
}
