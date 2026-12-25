import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { EntrepriseService } from '../../services/Inscription/entreprise-service';
import { UserService } from '../../services/user/user-service';
import { NotificationService } from '../../services/notification/notification-service';
import { mesentreprise } from '../../models/Entreprise/entreprise-model';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { FormsModule } from '@angular/forms';
import { infoStatutEntreprise } from '../../shared/statut-entreprise';
import { messageErreurApi } from '../../shared/statut-candidature';

type TypeAction = 'refuser' | 'supprimer' | 'bloquer' | 'debloquer';
type Action = { type: TypeAction; compte: mesentreprise };

/**
 * Gestion des entreprises (admin) — lot 4.
 * Corrections : le statut de chaque entreprise s'affiche (l'API ne le
 * renvoyait pas), la liste se met à jour après validation (avant : il
 * fallait recharger la page), confirmations intégrées au lieu de
 * window.confirm(), suppression de compte, recherche et filtres.
 */
@Component({
  selector: 'app-entrepriseliste',
  imports: [TPipe, DatePipe, DecimalPipe, FormsModule, Confirmation, RouterLink],
  templateUrl: './entrepriseliste.html',
})
export class Entrepriseliste implements OnInit {
  private entrepriseService = inject(EntrepriseService);
  private userService = inject(UserService);
  private notifications = inject(NotificationService);

  readonly comptes = signal<mesentreprise[]>([]);
  readonly chargement = signal(true);
  readonly erreur = signal(false);
  readonly recherche = signal('');
  readonly filtre = signal('');
  readonly action = signal<Action | null>(null);
  readonly enCours = signal<string | null>(null);
  readonly infoStatut = infoStatutEntreprise;
  readonly erreurMotif = signal('');

  /** Titre et bouton de la fenêtre de confirmation, selon l'action */
  readonly TEXTES: Record<TypeAction, { titre: string; bouton: string }> = {
    refuser: { titre: 'Refuser cette entreprise ?', bouton: 'Refuser' },
    supprimer: { titre: 'Supprimer ce compte ?', bouton: 'Supprimer' },
    bloquer: { titre: 'Bloquer cette entreprise ?', bouton: 'Bloquer' },
    debloquer: { titre: 'Débloquer cette entreprise ?', bouton: 'Débloquer' },
  };

  readonly filtres = [
    { valeur: '', libelle: 'Toutes' },
    { valeur: 'en_cours', libelle: 'À examiner' },
    { valeur: 'a_completer', libelle: 'À compléter' },
    { valeur: 'brouillon', libelle: 'Incomplets' },
    { valeur: 'valider', libelle: 'Validées' },
    { valeur: 'annuler', libelle: 'Refusées' },
    { valeur: 'bloque', libelle: 'Bloquées' },
    // Lot 2.2 premium : moins de 50 % de réponses (sur au moins 5 candidatures)
    { valeur: 'ne_repond_pas', libelle: 'Ne répond pas' },
  ];

  /** Statut, ou filtre « Ne répond pas » (réactivité calculée par l'API) */
  private correspond(c: mesentreprise, filtre: string): boolean {
    if (!filtre) return true;
    if (filtre === 'ne_repond_pas') return !!c.reactivite?.ne_repond_pas;
    return c.entreprise?.statut === filtre;
  }

  readonly affichees = computed(() => {
    const terme = this.recherche().trim().toLowerCase();
    return this.comptes().filter(
      (c) =>
        this.correspond(c, this.filtre()) &&
        (!terme || `${c.entreprise?.nom_entreprise} ${c.email} ${c.entreprise?.secteur_activite}`.toLowerCase().includes(terme))
    );
  });

  compter(statut: string): number {
    return this.comptes().filter((c) => this.correspond(c, statut)).length;
  }

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement.set(true);
    this.erreur.set(false);
    this.entrepriseService.getEntreprisliste().subscribe({
      next: (data) => {
        this.comptes.set(data.liste_des_entreprises);
        this.chargement.set(false);
      },
      error: () => {
        this.erreur.set(true);
        this.chargement.set(false);
      },
    });
  }

  /** Motif du refus (facultatif), envoyé à l'entreprise par email */
  motifRefus = '';

  ouvrir(type: TypeAction, compte: mesentreprise): void {
    this.motifRefus = '';
    this.erreurMotif.set('');
    this.action.set({ type, compte });
  }

  fermer(): void {
    this.action.set(null);
    this.motifRefus = '';
    this.erreurMotif.set('');
  }

  confirmerAction(): void {
    const a = this.action();
    if (!a) return;
    if (a.type === 'bloquer' && this.motifRefus.trim().length < 10) {
      this.erreurMotif.set(this.motifRefus.trim() ? 'Le motif doit faire au moins 10 caractères.' : 'Indiquez le motif du blocage : il sera envoyé à l\'entreprise.');
      return;
    }
    this.enCours.set(a.compte.id);

    if (a.type === 'bloquer' || a.type === 'debloquer') {
      const appel = a.type === 'bloquer' ? this.entrepriseService.bloquer(a.compte.id, this.motifRefus.trim())
        : this.entrepriseService.debloquer(a.compte.id);
      appel.subscribe({
        next: (reponse) => {
          this.majStatut(a.compte, a.type === 'bloquer' ? 'bloque' : 'valider');
          reponse.email_envoye ? this.notifications.succes(reponse.message) : this.notifications.avertissement(reponse.message);
          this.fermer();
        },
        error: (err) => this.echec(err),
      });
    } else if (a.type === 'refuser') {
      this.entrepriseService.CancelEntreprise(a.compte.id, this.motifRefus.trim() || null).subscribe({
        next: (reponse) => {
          this.majStatut(a.compte, 'annuler');
          reponse.email_envoye ? this.notifications.succes(reponse.message) : this.notifications.avertissement(reponse.message);
          this.action.set(null);
          this.motifRefus = '';
        },
        error: (err) => this.echec(err),
      });
    } else {
      this.userService.supprimerUtilisateur(a.compte.id).subscribe({
        next: () => {
          this.comptes.update((l) => l.filter((c) => c.id !== a.compte.id));
          this.notifications.succes('Compte entreprise supprimé.');
          this.enCours.set(null);
          this.action.set(null);
        },
        error: (err) => this.echec(err),
      });
    }
  }

  messageConfirmation(): string {
    const a = this.action();
    if (!a) return '';
    const nom = a.compte.entreprise?.nom_entreprise ?? a.compte.email;
    return {
      refuser: `${nom} ne pourra pas se connecter et en sera informée par email. Vous pourrez la valider plus tard.`,
      supprimer: `Le compte de ${nom}, ses offres et les candidatures reçues (CV compris) seront définitivement supprimés.`,
      bloquer: `${nom} ne pourra plus se connecter et ses offres seront masquées. Elle recevra le motif par email.`,
      debloquer: `${nom} pourra de nouveau se connecter et ses offres encore valables redeviendront visibles. Elle sera prévenue par email.`,
    }[a.type];
  }

  private majStatut(compte: mesentreprise, statut: 'valider' | 'annuler' | 'bloque'): void {
    this.comptes.update((l) =>
      l.map((c) => (c.id === compte.id && c.entreprise ? { ...c, entreprise: { ...c.entreprise, statut } } : c))
    );
    this.enCours.set(null);
  }

  private echec(err: unknown): void {
    this.notifications.erreur(messageErreurApi(err, "L'action a échoué."));
    this.enCours.set(null);
    this.action.set(null);
  }
}
