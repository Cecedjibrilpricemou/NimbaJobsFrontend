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

  /** Lot A3.2 : bloquer / débloquer un compte candidat */
  readonly filtreBloques = signal(false);
  readonly aBloquer = signal<{ e: Users; type: 'bloquer' | 'debloquer' } | null>(null);
  readonly motif = signal('');
  readonly erreurMotif = signal<string | null>(null);
  readonly blocage = signal(false);
  readonly nombreBloques = computed(() => this.etudiants().filter((e) => !!e.bloque_le).length);

  readonly affiches = computed(() => {
    const terme = this.recherche().trim().toLowerCase();
    const liste = this.filtreBloques() ? this.etudiants().filter((e) => !!e.bloque_le) : this.etudiants();
    if (!terme) return liste;
    return liste.filter((e) =>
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

  ouvrirBlocage(e: Users, type: 'bloquer' | 'debloquer'): void {
    this.motif.set('');
    this.erreurMotif.set(null);
    this.aBloquer.set({ e, type });
  }

  confirmerBlocage(): void {
    const action = this.aBloquer();
    if (!action) return;
    const motif = this.motif().trim();
    if (action.type === 'bloquer' && motif.length < 10) {
      this.erreurMotif.set('Le motif doit faire au moins 10 caractères.');
      return;
    }
    this.blocage.set(true);
    const appel = action.type === 'bloquer'
      ? this.userService.bloquerCandidat(action.e.id, motif)
      : this.userService.debloquerCandidat(action.e.id);
    appel.subscribe({
      next: (r) => {
        this.etudiants.update((l) => l.map((x) => x.id !== action.e.id ? x
          : { ...x, bloque_le: action.type === 'bloquer' ? new Date().toISOString() : null, motif_blocage: action.type === 'bloquer' ? motif : null }));
        this.notifications.succes(r.message);
        this.aBloquer.set(null);
        this.blocage.set(false);
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, 'La décision n\'a pas pu être enregistrée.'));
        this.blocage.set(false);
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
