import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { EtudiantService } from '../../services/Inscription/etudiant-service';
import { UserService } from '../../services/user/user-service';
import { NotificationService } from '../../services/notification/notification-service';
import { Users } from '../../models/user/user-model';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { messageErreurApi } from '../../shared/statut-candidature';

import { libelleTypeProfil } from '../../shared/type-offre';
import { resumeProfil } from '../../shared/profil-candidat';

/**
 * Liste des étudiants (admin) — lot 4.
 * Avant : id / email / nom / prénom uniquement, et plantage de l'affichage
 * si un étudiant n'avait pas de profil (item.profile.nom sur null).
 * Maintenant : formation, nombre de candidatures, recherche, suppression.
 */
@Component({
  selector: 'app-etudiantliste',
  imports: [TPipe, DatePipe, Confirmation],
  templateUrl: './etudiantliste.html',
})
export class Etudiantliste implements OnInit {
  readonly libelleTypeProfil = libelleTypeProfil;
  readonly resume = resumeProfil;

  private etudiantService = inject(EtudiantService);
  private userService = inject(UserService);
  private notifications = inject(NotificationService);

  readonly etudiants = signal<Users[]>([]);
  readonly chargement = signal(true);
  readonly erreur = signal(false);
  readonly recherche = signal('');
  readonly aSupprimer = signal<Users | null>(null);
  readonly suppression = signal(false);

  readonly affiches = computed(() => {
    const terme = this.recherche().trim().toLowerCase();
    if (!terme) return this.etudiants();
    return this.etudiants().filter((e) =>
      `${e.email} ${e.profile?.nom ?? ''} ${e.profile?.prenom ?? ''} ${e.profile?.filiere ?? ''} ${e.profile?.etablissement ?? ''}`
        .toLowerCase().includes(terme)
    );
  });

  nom(e: Users): string {
    return e.profile?.prenom || e.profile?.nom ? `${e.profile?.prenom ?? ''} ${e.profile?.nom ?? ''}`.trim() : 'Profil non complété';
  }

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement.set(true);
    this.erreur.set(false);
    this.etudiantService.getstudentlist().subscribe({
      next: (data) => {
        this.etudiants.set(data.liste_des_etudiants);
        this.chargement.set(false);
      },
      error: () => {
        this.erreur.set(true);
        this.chargement.set(false);
      },
    });
  }

  supprimer(): void {
    const e = this.aSupprimer();
    if (!e) return;
    this.suppression.set(true);
    this.userService.supprimerUtilisateur(e.id).subscribe({
      next: () => {
        this.etudiants.update((l) => l.filter((x) => x.id !== e.id));
        this.notifications.succes('Compte candidat supprimé.');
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
