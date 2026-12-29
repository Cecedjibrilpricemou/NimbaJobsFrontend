import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CandidatureService, enregistrerFichier } from '../../services/candidature/candidature-service';
import { NotificationService } from '../../services/notification/notification-service';
import { CandidatureModel, ReponseEntretien } from '../../models/candidature/candidature-model';
import { iconeEntretien, ouEntretien } from '../../shared/entretien';
import { estEnCours, etapesPetitBoulot, etapesSuivi, infoStatut, infoStatutPetitBoulot, messageErreurApi } from '../../shared/statut-candidature';
import { LieuOffrePipe } from '../../shared/lieu-offre';
import { PetitBoulotService } from '../../services/petit-boulot/petit-boulot-service';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { DemandesPresentation } from './demandes-presentation';
import { CandidaturesExternes } from './candidatures-externes';

/**
 * "Mes candidatures" (espace étudiant).
 * Lot 3 :
 *  - la liste était toujours vide (user_id jamais enregistré) : l'API
 *    identifie désormais l'étudiant par son token ;
 *  - affichage du titre de l'offre et de l'entreprise (au lieu des ids) ;
 *  - statuts traduits et colorés correctement ;
 *  - téléchargement du CV PDF et retrait d'une candidature en attente.
 *
 * Priorité 2 — suivi réel : chaque candidature affiche une frise
 * (envoyée -> consultée -> entretien -> décision), la date et le lieu de
 * l'entretien et le message de l'entreprise (consignes, motif du refus).
 */
@Component({
  selector: 'app-candidatures',
  imports: [TPipe, DatePipe, RouterLink, LieuOffrePipe, Confirmation, DemandesPresentation, CandidaturesExternes],
  templateUrl: './candidatures.html',
  styleUrl: './candidatures.css'
})
export class Candidatures implements OnInit {
  private candidatureService = inject(CandidatureService);
  private notifications = inject(NotificationService);
  private petitsBoulots = inject(PetitBoulotService);

  readonly candidatures = signal<CandidatureModel[]>([]);
  readonly chargement = signal(true);
  readonly erreur = signal(false);
  /** Filtre actif ('' = toutes) */
  readonly filtre = signal<'' | 'en_cours' | 'entretien' | 'acceptee' | 'refusee'>('');
  /** Candidature dont on demande confirmation du retrait */
  readonly aRetirer = signal<CandidatureModel | null>(null);
  readonly actionEnCours = signal<string | null>(null);
  readonly infoStatut = infoStatut;
  readonly etapesSuivi = etapesSuivi;
  readonly iconeEntretien = iconeEntretien;
  readonly ouEntretien = ouEntretien;

  readonly filtres = [
    { valeur: '', libelle: 'Toutes' },
    { valeur: 'en_cours', libelle: 'En cours' },
    { valeur: 'entretien', libelle: 'Entretiens' },
    { valeur: 'acceptee', libelle: 'Acceptées ou retenues' },
    { valeur: 'refusee', libelle: 'Non retenues' },
  ] as const;

  private correspond(c: CandidatureModel, f: string): boolean {
    if (!f) return true;
    if (f === 'en_cours') return estEnCours(c.status);
    if (f === 'refusee') return c.status === 'refusee' || c.status === 'annulee' || c.status === 'cloturee';
    if (f === 'acceptee') return ['acceptee', 'retenue', 'terminee'].includes(c.status);
    return c.status === f;
  }

  // ---------- Lot A3.3 : réponses aux petits boulots ----------

  estPetitBoulot(c: CandidatureModel): boolean {
    return c.offre?.type === 'petit_boulot';
  }

  statut(c: CandidatureModel) {
    return this.estPetitBoulot(c) ? infoStatutPetitBoulot(c.status, c.annulee_par) : infoStatut(c.status);
  }

  etapes(c: CandidatureModel) {
    return this.estPetitBoulot(c) ? etapesPetitBoulot(c.status) : etapesSuivi(c.status, !!c.date_entretien);
  }

  /** Personne (nom court) ou entreprise qui a publié */
  recruteur(c: CandidatureModel): string {
    return c.offre?.publie_par?.nom ?? c.offre?.entreprise?.nom_entreprise ?? '—';
  }

  /** Lien d'appel : chiffres et + seulement */
  lienTel(tel: string): string {
    return 'tel:' + tel.replace(/[^0-9+]/g, '');
  }

  /** Candidature retenue dont on demande le désistement (motif obligatoire) */
  readonly aDesister = signal<CandidatureModel | null>(null);
  readonly motifDesistement = signal('');
  readonly erreurDesistement = signal<string | null>(null);

  ouvrirDesistement(c: CandidatureModel): void {
    this.motifDesistement.set('');
    this.erreurDesistement.set(null);
    this.aDesister.set(c);
  }

  confirmerDesistement(): void {
    const c = this.aDesister();
    if (!c) return;
    const motif = this.motifDesistement().trim();
    if (motif.length < 10) {
      this.erreurDesistement.set('Le motif doit faire au moins 10 caractères.');
      return;
    }
    this.actionEnCours.set(`desister-${c.id}`);
    this.petitsBoulots.desister(c.id, motif).subscribe({
      next: (r) => {
        this.notifications.succes(r.message);
        this.aDesister.set(null);
        this.actionEnCours.set(null);
        this.charger();
      },
      error: (err) => {
        this.erreurDesistement.set(messageErreurApi(err, 'Impossible d\'enregistrer le désistement.'));
        this.actionEnCours.set(null);
      },
    });
  }

  readonly affichees = computed(() => this.candidatures().filter((c) => this.correspond(c, this.filtre())));

  /** Entretiens à venir, rappelés en haut de page */
  readonly prochainsEntretiens = computed(() =>
    this.candidatures()
      .filter((c) => c.status === 'entretien' && c.date_entretien && new Date(c.date_entretien) >= new Date())
      .sort((a, b) => (a.date_entretien! < b.date_entretien! ? -1 : 1))
  );

  // ---------- Lot 6.2 : réponse à l'entretien et agenda ----------

  /** Candidature dont le formulaire « Proposer un autre créneau » est ouvert */
  readonly autreCreneau = signal<CandidatureModel['id'] | null>(null);
  readonly messageCreneau = signal('');

  entretienAVenir(c: CandidatureModel): boolean {
    return c.status === 'entretien' && !!c.date_entretien && new Date(c.date_entretien).getTime() > Date.now();
  }

  ouvrirAutreCreneau(c: CandidatureModel): void {
    this.messageCreneau.set('');
    this.autreCreneau.set(this.autreCreneau() === c.id ? null : c.id);
  }

  repondre(c: CandidatureModel, reponse: ReponseEntretien): void {
    const message = this.messageCreneau().trim();
    if (reponse === 'autre_creneau' && message.length < 5) return;
    this.actionEnCours.set(`reponse-${c.id}`);
    this.candidatureService.repondreEntretien(c.id, reponse, reponse === 'autre_creneau' ? message : undefined).subscribe({
      next: (r) => {
        const maj = r.candidature;
        this.candidatures.update((liste) => liste.map((x) => x.id === c.id ? {
          ...x, entretien_reponse: maj.entretien_reponse, entretien_reponse_le: maj.entretien_reponse_le,
          entretien_reponse_message: maj.entretien_reponse_message,
        } : x));
        this.notifications.succes(r.message);
        this.autreCreneau.set(null);
        this.actionEnCours.set(null);
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, 'Votre réponse n\'a pas pu être envoyée.'));
        this.actionEnCours.set(null);
      },
    });
  }

  ajouterAgenda(c: CandidatureModel): void {
    this.actionEnCours.set(`ics-${c.id}`);
    this.candidatureService.telechargerEntretienIcs(c.id).subscribe({
      next: (blob) => {
        enregistrerFichier(blob, `entretien-${c.id}.ics`);
        this.actionEnCours.set(null);
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, 'Le fichier agenda est indisponible.'));
        this.actionEnCours.set(null);
      },
    });
  }

  compter(f: string): number {
    return this.candidatures().filter((c) => this.correspond(c, f)).length;
  }

  /** Retrait possible tant que l'entreprise n'a ni programmé d'entretien ni décidé (règle de l'API) */
  peutRetirer(c: CandidatureModel): boolean {
    return c.status === 'en_attente' || c.status === 'vue';
  }

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement.set(true);
    this.erreur.set(false);
    this.candidatureService.mesCandidatures().subscribe({
      next: (liste) => {
        this.candidatures.set(liste);
        this.chargement.set(false);
      },
      error: () => {
        this.erreur.set(true);
        this.chargement.set(false);
      },
    });
  }

  telechargerCv(c: CandidatureModel): void {
    this.actionEnCours.set(`cv-${c.id}`);
    this.candidatureService.telechargerCv(c.id).subscribe({
      next: (blob) => {
        enregistrerFichier(blob, `CV-${c.offre?.titre ?? 'candidature'}.pdf`);
        this.actionEnCours.set(null);
      },
      error: () => {
        this.notifications.erreur('Impossible de télécharger le CV.');
        this.actionEnCours.set(null);
      },
    });
  }

  confirmerRetrait(): void {
    const c = this.aRetirer();
    if (!c) return;
    this.actionEnCours.set(`retrait-${c.id}`);
    this.candidatureService.retirerCandidature(c.id).subscribe({
      next: () => {
        this.candidatures.update((liste) => liste.filter((x) => x.id !== c.id));
        this.notifications.succes('Votre candidature a été retirée.');
        this.aRetirer.set(null);
        this.actionEnCours.set(null);
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, 'Impossible de retirer la candidature.'));
        this.aRetirer.set(null);
        this.actionEnCours.set(null);
      },
    });
  }
}
