import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { DetailReactivite, OffreService } from '../../services/offre/offre-service';
import { ReactiviteEntreprise } from '../../shared/reactivite/reactivite';
import { CandidatureService } from '../../services/candidature/candidature-service';
import { AuthService } from '../../services/Auth/auth-service';
import { OffreModel } from '../../models/offre/offre-model';
import { CandidatureModel } from '../../models/candidature/candidature-model';
import { infoStatut } from '../../shared/statut-candidature';
import { infoStatutOffre } from '../../shared/statut-offre';

/**
 * Tableau de bord de l'entreprise (lot 4).
 * Remplace "DashEtudiant" (mal nommé) qui faisait 4 appels séparés pour
 * 4 compteurs. Ici : 2 appels (mes offres + candidatures reçues), les
 * compteurs sont calculés à partir des données, et on affiche ce qui
 * demande une action : les candidatures en attente.
 */
@Component({
  selector: 'app-entreprise-accueil',
  imports: [TPipe, RouterLink, DatePipe, ReactiviteEntreprise],
  templateUrl: './entreprise-accueil.html',
})
export class EntrepriseAccueil implements OnInit {
  readonly auth = inject(AuthService);
  private offreService = inject(OffreService);
  private candidatureService = inject(CandidatureService);

  readonly chargement = signal(true);
  readonly offres = signal<OffreModel[]>([]);
  readonly candidatures = signal<CandidatureModel[]>([]);
  /** Lot 2.2 premium : taux et délai de réponse, visibles par les candidats */
  readonly reactivite = signal<DetailReactivite | null>(null);
  readonly infoStatut = infoStatut;
  readonly infoStatutOffre = infoStatutOffre;

  readonly stats = computed(() => {
    const c = this.candidatures();
    return {
      offres: this.offres().length,
      offresEnCours: this.offres().filter((o) => o.statut === 'en_cours').length,
      candidatures: c.length,
      // Priorité 2 : "à traiter" = reçue ou seulement consultée (pas encore d'entretien ni de décision)
      enAttente: c.filter((x) => x.status === 'en_attente' || x.status === 'vue').length,
      acceptees: c.filter((x) => x.status === 'acceptee').length,
      // Lot 2 premium : candidatures sans réponse depuis plus de 10 jours (calculé par l'API, offre par offre)
      enRetard: this.offres().reduce((total, o) => total + (o.candidatures_en_retard_count ?? 0), 0),
    };
  });

  /** Les 5 dernières candidatures à traiter */
  readonly aTraiter = computed(() => this.candidatures().filter((c) => c.status === 'en_attente' || c.status === 'vue').slice(0, 5));
  readonly offresRecentes = computed(() => this.offres().slice(0, 5));

  nomCandidat(c: CandidatureModel): string {
    const p = c.user?.profile;
    return p?.prenom || p?.nom ? `${p?.prenom ?? ''} ${p?.nom ?? ''}`.trim() : (c.user?.email ?? 'Candidat');
  }

  ngOnInit(): void {
    forkJoin({
      offres: this.offreService.mesOffres().pipe(catchError(() => of([] as OffreModel[]))),
      candidatures: this.candidatureService.getlistecandidature().pipe(catchError(() => of([] as CandidatureModel[]))),
      reactivite: this.offreService.maReactivite().pipe(catchError(() => of(null))),
    }).subscribe(({ offres, candidatures, reactivite }) => {
      this.offres.set(offres);
      this.reactivite.set(reactivite);
      this.candidatures.set(candidatures);
      this.chargement.set(false);
    });
  }
}
