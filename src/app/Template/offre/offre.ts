import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { OffreModel } from '../../models/offre/offre-model';
import { OffreService } from '../../services/offre/offre-service';
import { NotificationService } from '../../services/notification/notification-service';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { infoStatutOffre } from '../../shared/statut-offre';
import { infoModeration } from '../../shared/signalement';
import { infoTypeOffre } from '../../shared/type-offre';
import { messageErreurApi } from '../../shared/statut-candidature';
import { LieuOffrePipe } from '../../shared/lieu-offre';

/**
 * "Mes offres" (espace entreprise).
 * Lot 4 :
 *  - n'affiche QUE les offres de l'entreprise connectée (avant : la liste
 *    publique de toutes les entreprises, avec des boutons "Delete" qui
 *    échouaient en silence sur les offres des autres) ;
 *  - recherche, filtre par statut, nombre de candidatures par offre ;
 *  - suppression après confirmation, retirée de la liste sans recharger.
 */
@Component({
  selector: 'app-offre',
  imports: [TPipe, RouterLink, DatePipe, Confirmation, LieuOffrePipe],
  templateUrl: './offre.html',
})
export class Offre implements OnInit {
  private offreservice = inject(OffreService);
  private notifications = inject(NotificationService);

  readonly offres = signal<OffreModel[]>([]);
  readonly chargement = signal(true);
  readonly erreur = signal(false);
  readonly recherche = signal('');
  readonly filtre = signal('');
  readonly aSupprimer = signal<OffreModel | null>(null);
  readonly suppression = signal(false);
  /** Lot 2 premium : clôture manuelle (définitive) des candidatures */
  readonly aCloturer = signal<OffreModel | null>(null);
  readonly cloture = signal(false);
  readonly infoStatutOffre = infoStatutOffre;
  /** Lot Confiance : offre en vérification ou retirée par l'équipe */
  readonly infoModeration = infoModeration;
  readonly infoTypeOffre = infoTypeOffre;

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
        (!terme || `${o.titre} ${o.location}`.toLowerCase().includes(terme))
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
    this.offreservice.mesOffres().subscribe({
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

  /** Les candidatures se font sur Nimba Jobs et sont encore ouvertes (pas pour un petit boulot) */
  peutCloturer(o: OffreModel): boolean {
    return !o.candidatures_closes && o.type !== 'petit_boulot' && !o.lien_candidature;
  }

  cloturer(): void {
    const offre = this.aCloturer();
    if (!offre) return;
    this.cloture.set(true);
    this.offreservice.cloturerCandidatures(offre.id).subscribe({
      next: (reponse) => {
        this.offres.update((liste) => liste.map((o) => (o.id === offre.id ? { ...o, ...reponse.offre, candidatures_count: o.candidatures_count,
          candidatures_en_attente_count: o.candidatures_en_attente_count, candidatures_en_retard_count: o.candidatures_en_retard_count } : o)));
        this.notifications.succes(reponse.message);
        this.aCloturer.set(null);
        this.cloture.set(false);
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, 'La clôture des candidatures a échoué.'));
        this.cloture.set(false);
      },
    });
  }

  supprimer(): void {
    const offre = this.aSupprimer();
    if (!offre) return;
    this.suppression.set(true);
    this.offreservice.deleteOffre(offre.id).subscribe({
      next: () => {
        this.offres.update((liste) => liste.filter((o) => o.id !== offre.id));
        this.notifications.succes(`L'offre « ${offre.titre} » a été supprimée.`);
        this.aSupprimer.set(null);
        this.suppression.set(false);
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, "La suppression de l'offre a échoué."));
        this.suppression.set(false);
      },
    });
  }
}
