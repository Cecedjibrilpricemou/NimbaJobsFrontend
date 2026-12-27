import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import { EntrepriseService } from '../../services/Inscription/entreprise-service';
import { EtudiantService } from '../../services/Inscription/etudiant-service';
import { OffreService } from '../../services/offre/offre-service';
import { CandidatureService } from '../../services/candidature/candidature-service';
import { Messagesservice } from '../../services/message/messagesservice';
import { NotificationService } from '../../services/notification/notification-service';
import { mesentreprise } from '../../models/Entreprise/entreprise-model';
import { messageErreurApi } from '../../shared/statut-candidature';
import { ParametresService } from '../../services/parametres/parametres-service';

/**
 * Tableau de bord administrateur (lot 4).
 * Avant : 2 compteurs seulement. Maintenant : vue d'ensemble de la
 * plateforme + liste des entreprises EN ATTENTE DE VALIDATION, la seule
 * action qui bloque un utilisateur (une entreprise ne peut pas se
 * connecter tant qu'elle n'est pas validée).
 */
@Component({
  selector: 'app-dashboardadmin',
  imports: [TPipe, RouterLink, DatePipe],
  templateUrl: './dashboardadmin.html',
})
export class Dashboardadmin implements OnInit {
  private entrepriseService = inject(EntrepriseService);
  private etudiantService = inject(EtudiantService);
  private offreService = inject(OffreService);
  private candidatureService = inject(CandidatureService);
  private messageService = inject(Messagesservice);
  private notifications = inject(NotificationService);
  readonly parametres = inject(ParametresService);

  readonly chargement = signal(true);
  readonly entreprises = signal<mesentreprise[]>([]);
  readonly stats = signal({ etudiants: 0, offres: 0, candidatures: 0, messages: 0 });
  readonly validationEnCours = signal<string | null>(null);

  readonly aValider = computed(() => this.entreprises().filter((e) => e.entreprise?.statut === 'en_cours'));

  ngOnInit(): void {
    // Chaque appel a sa valeur de secours : une erreur n'empêche pas les autres compteurs
    forkJoin({
      entreprises: this.entrepriseService.getEntreprisliste().pipe(catchError(() => of({ status: '', liste_des_entreprises: [] as mesentreprise[] }))),
      etudiants: this.etudiantService.getetudiantnombre().pipe(catchError(() => of({ nombre_etudiants: 0 }))),
      offres: this.offreService.getoffreliste().pipe(catchError(() => of([]))),
      candidatures: this.candidatureService.getlistecandidature().pipe(catchError(() => of([]))),
      messages: this.messageService.liste({ statut: 'tous' }).pipe(map((p) => p.total), catchError(() => of(0))),
    }).subscribe((r) => {
      this.entreprises.set(r.entreprises.liste_des_entreprises);
      this.stats.set({
        etudiants: r.etudiants.nombre_etudiants,
        offres: r.offres.length,
        candidatures: r.candidatures.length,
        messages: r.messages,
      });
      this.chargement.set(false);
    });
  }

  valider(compte: mesentreprise): void {
    this.validationEnCours.set(compte.id);
    this.entrepriseService.ValidateEntreprise(compte.id).subscribe({
      next: (reponse) => {
        this.entreprises.update((liste) =>
          liste.map((e) => (e.id === compte.id && e.entreprise ? { ...e, entreprise: { ...e.entreprise, statut: 'valider' } } : e))
        );
        // Indique si l'email avec le lien de l'espace pro est bien parti
        reponse.email_envoye ? this.notifications.succes(reponse.message) : this.notifications.avertissement(reponse.message);
        this.validationEnCours.set(null);
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, 'La validation a échoué.'));
        this.validationEnCours.set(null);
      },
    });
  }
}
