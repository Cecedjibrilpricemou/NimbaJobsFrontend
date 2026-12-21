import { TPipe } from '../shared/preferences/traduction';
import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { OffreService } from '../services/offre/offre-service';
import { NotificationService } from '../services/notification/notification-service';
import { OffreModel } from '../models/offre/offre-model';
import { CandidatureModel } from '../models/candidature/candidature-model';
import { TableauCandidatures } from '../shared/tableau-candidatures/tableau-candidatures';
import { infoStatutOffre } from '../shared/statut-offre';
import { LieuOffrePipe, RemunerationPipe } from '../shared/lieu-offre';
import { infoModeration } from '../shared/signalement';

/**
 * Détail d'une offre + ses candidatures (espace entreprise) — lot 4.
 * Avant : simple fiche de l'offre, sans les candidatures reçues.
 */
@Component({
  selector: 'app-afficher-offre-component',
  standalone: true,
  imports: [TPipe, RouterLink, DatePipe, TableauCandidatures, LieuOffrePipe, RemunerationPipe],
  templateUrl: './afficher-offre-component.html',
})
export class AfficherOffreComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private offreService = inject(OffreService);
  private notifications = inject(NotificationService);

  readonly offre = signal<OffreModel | null>(null);
  readonly candidatures = signal<CandidatureModel[]>([]);
  readonly infoStatutOffre = infoStatutOffre;
  readonly infoModeration = infoModeration;

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    forkJoin({
      offre: this.offreService.afficherOffre(id),
      candidatures: this.offreService.candidaturesDeLOffre(id),
    }).subscribe({
      next: ({ offre, candidatures }) => {
        this.offre.set(offre.offre);
        // L'API de cette route ne joint pas l'offre : on l'ajoute pour l'affichage
        this.candidatures.set(
          candidatures.candidatures.map((c) => ({ ...c, offre: { id, titre: offre.offre.titre } }))
        );
      },
      error: () => {
        this.notifications.erreur("Cette offre n'existe pas ou ne vous appartient pas.");
        this.router.navigate(['/entreprisedashboard/offre']);
      },
    });
  }
}
