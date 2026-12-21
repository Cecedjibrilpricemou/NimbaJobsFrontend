import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { OffreService } from '../../services/offre/offre-service';
import { NotificationService } from '../../services/notification/notification-service';
import { OffreModel } from '../../models/offre/offre-model';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { infoStatutOffre } from '../../shared/statut-offre';
import { infoModeration } from '../../shared/signalement';
import { messageErreurApi } from '../../shared/statut-candidature';
import { LieuOffrePipe } from '../../shared/lieu-offre';

/**
 * Toutes les offres (admin) — lot 4.
 * Avant : la page ne chargeait jamais rien (la méthode de chargement
 * existait mais n'était jamais appelée). Ajout : filtres, recherche et
 * suppression d'une offre (modération).
 */
@Component({
  selector: 'app-offreliste',
  imports: [TPipe, DatePipe, Confirmation, LieuOffrePipe, RouterLink],
  templateUrl: './offreliste.html',
})
export class Offreliste implements OnInit {
  private offreService = inject(OffreService);
  private notifications = inject(NotificationService);

  readonly offres = signal<OffreModel[]>([]);
  readonly chargement = signal(true);
  readonly erreur = signal(false);
  readonly recherche = signal('');
  readonly filtre = signal('');
  readonly aSupprimer = signal<OffreModel | null>(null);
  readonly suppression = signal(false);
  readonly infoStatutOffre = infoStatutOffre;
  /** Lot Confiance : offre en vérification ou retirée par l'équipe */
  readonly infoModeration = infoModeration;

  readonly filtres = [
    { valeur: '', libelle: 'Toutes' },
    { valeur: 'en_cours', libelle: 'En cours' },
    { valeur: 'en_attente', libelle: 'À venir' },
    { valeur: 'expire', libelle: 'Expirées' },
  ];

  readonly affichees = computed(() => {
    const terme = this.recherche().trim().toLowerCase();
    return this.offres().filter(
      (o) =>
        (!this.filtre() || o.statut === this.filtre()) &&
        (!terme || `${o.titre} ${o.location} ${o.entreprise_nom}`.toLowerCase().includes(terme))
    );
  });

  compter(statut: string): number {
    return statut ? this.offres().filter((o) => o.statut === statut).length : this.offres().length;
  }

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement.set(true);
    this.erreur.set(false);
    this.offreService.getoffreliste().subscribe({
      next: (offres) => {
        this.offres.set(offres);
        this.chargement.set(false);
      },
      error: () => {
        this.erreur.set(true);
        this.chargement.set(false);
      },
    });
  }

  supprimer(): void {
    const o = this.aSupprimer();
    if (!o) return;
    this.suppression.set(true);
    this.offreService.deleteOffre(o.id).subscribe({
      next: () => {
        this.offres.update((l) => l.filter((x) => x.id !== o.id));
        this.notifications.succes('Offre supprimée.');
        this.aSupprimer.set(null);
        this.suppression.set(false);
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, 'La suppression a échoué.'));
        this.suppression.set(false);
      },
    });
  }
}
