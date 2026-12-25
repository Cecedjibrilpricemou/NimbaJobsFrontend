import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { OffreModel } from '../../models/offre/offre-model';
import { OffreService } from '../../services/offre/offre-service';
import { NotificationService } from '../../services/notification/notification-service';
import { AuthService } from '../../services/Auth/auth-service';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { infoStatutOffre } from '../../shared/statut-offre';
import { infoModeration } from '../../shared/signalement';
import { infoTypeOffre } from '../../shared/type-offre';
import { messageErreurApi } from '../../shared/statut-candidature';
import { LieuOffrePipe } from '../../shared/lieu-offre';
import { AbonnementService, PlacesALaUne } from '../../services/abonnement/abonnement-service';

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
  styles: `.places-une { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem .8rem; font-size: .92rem; color: var(--gs-texte-doux); }
           .gs-btn-action.une i { color: var(--nj-attente); }`,
  templateUrl: './offre.html',
})
export class Offre implements OnInit {
  readonly auth = inject(AuthService);
  private offreservice = inject(OffreService);
  private notifications = inject(NotificationService);
  private abonnements = inject(AbonnementService);
  private router = inject(Router);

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
  /** Lot 3.2 : places « À la une » et offre à mettre à la une */
  readonly places = signal<PlacesALaUne | null>(null);
  readonly aMettreALaUne = signal<OffreModel | null>(null);
  readonly miseALaUne = signal(false);
  readonly placesPleines = computed(() => !!this.places() && this.places()!.places_prises >= this.places()!.places_max);
  readonly assezDeCredits = computed(() => !!this.places() && this.places()!.solde_credits >= this.places()!.credits);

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
    this.chargerPlaces();
  }

  private chargerPlaces(): void {
    this.abonnements.placesALaUne().subscribe({ next: (p) => this.places.set(p), error: () => this.places.set(null) });
  }

  /** Offre en ligne, candidatures ouvertes, pas un petit boulot, pas déjà à la une */
  peutMettreALaUne(o: OffreModel): boolean {
    return !o.a_la_une && !o.candidatures_closes && o.type !== 'petit_boulot' && (!o.moderation || o.moderation === 'publiee');
  }

  /** Date de fin si l'offre est mise à la une maintenant */
  finALaUne(): Date {
    return new Date(Date.now() + (this.places()?.jours ?? 7) * 86_400_000);
  }

  messageALaUne(): string {
    const o = this.aMettreALaUne();
    const p = this.places();
    if (!o || !p) return '';
    if (!this.assezDeCredits()) {
      return `Il faut ${p.credits} crédits pour mettre une offre à la une ; vous en avez ${p.solde_credits}. Achetez des crédits ou un pass dans « Mon abonnement ».`;
    }
    const fin = this.finALaUne().toLocaleDateString('fr-FR');
    return `« ${o.titre} » sera à la une jusqu'au ${fin} (${p.jours} jours), en tête de la liste des offres. ${p.credits} crédits seront utilisés : il vous en restera ${p.solde_credits - p.credits}.`;
  }

  mettreALaUne(): void {
    const offre = this.aMettreALaUne();
    if (!offre) return;
    if (!this.assezDeCredits()) {
      this.aMettreALaUne.set(null);
      this.router.navigate(['/entreprisedashboard/abonnement']);
      return;
    }
    this.miseALaUne.set(true);
    this.abonnements.mettreALaUne(offre.id).subscribe({
      next: (r) => {
        this.offres.update((liste) => liste.map((o) => (o.id === offre.id ? { ...o, a_la_une: r.offre.a_la_une, a_la_une_jusqu_au: r.offre.a_la_une_jusqu_au } : o)));
        this.notifications.succes(r.message);
        this.aMettreALaUne.set(null);
        this.miseALaUne.set(false);
        this.chargerPlaces();
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, 'La mise à la une a échoué.'));
        this.aMettreALaUne.set(null);
        this.miseALaUne.set(false);
        this.chargerPlaces();
      },
    });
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
