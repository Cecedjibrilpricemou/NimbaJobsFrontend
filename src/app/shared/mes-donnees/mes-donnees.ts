import { TPipe } from '../preferences/traduction';
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { enregistrerFichier } from '../../services/candidature/candidature-service';
import { Confirmation } from '../confirmation/confirmation';

/**
 * "Mes données" : droits de l'utilisateur sur ses données personnelles.
 *  - télécharger toutes ses données (fichier JSON) ;
 *  - supprimer définitivement son compte (mot de passe demandé).
 * Affiché dans "Mon profil" (candidat), les paramètres et le dossier de l'entreprise.
 */
@Component({
  selector: 'app-mes-donnees',
  imports: [TPipe, RouterLink, Confirmation],
  template: `
    <section class="gs-carte p-3 p-md-4 mb-4" aria-labelledby="titre-donnees">
      <h5 id="titre-donnees" class="text-primary fw-semibold mb-1"><i class="ri-shield-user-line me-1" style="color:var(--gs-icone)"></i> {{ 'Mes données' | t }}</h5>
      <p class="small mb-3" style="color: var(--gs-texte-doux)">
        {{ 'Vos droits sur vos informations personnelles : voir la' | t }}
        <a routerLink="/confidentialite" target="_blank">{{ 'politique de confidentialité' | t }}</a>.</p>
      <div class="d-flex flex-wrap gap-2">
        <button type="button" class="btn btn-outline-primary btn-sm" [disabled]="exportEnCours()" (click)="exporter()">
          @if (exportEnCours()) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> }
          @else { <i class="ri-download-2-line me-1"></i> }
          {{ 'Télécharger mes données' | t }}</button>
        <button type="button" class="btn btn-outline-danger btn-sm" (click)="ouvrirSuppression()">
          <i class="ri-delete-bin-line me-1"></i> {{ 'Supprimer mon compte' | t }}</button>
      </div>
    </section>

    <app-confirmation [ouvert]="suppressionOuverte()" titre="Supprimer définitivement votre compte ?"
      message="Votre compte, votre profil, vos candidatures (ou vos offres et votre dossier) et vos fichiers seront effacés. Cette action est irréversible."
      libelleConfirmer="Supprimer mon compte" [danger]="true" [enCours]="suppressionEnCours()"
      (confirmer)="supprimer()" (annuler)="suppressionOuverte.set(false)">
      <label for="mdp-suppression" class="form-label small fw-semibold">{{ 'Mot de passe, pour confirmer' | t }}</label>
      <input id="mdp-suppression" type="password" class="form-control mb-2" autocomplete="current-password"
        [class.is-invalid]="erreur()" [value]="motDePasse()" (input)="motDePasse.set($any($event.target).value); erreur.set(null)">
      @if (erreur()) { <div class="text-danger small mb-2">{{ erreur() | t }}</div> }
      <p class="small mb-4" style="color: var(--gs-texte-doux)">{{ 'Conseil : téléchargez d\\'abord vos données si vous souhaitez les garder.' | t }}</p>
    </app-confirmation>
  `,
})
export class MesDonnees {
  private auth = inject(AuthService);
  private router = inject(Router);
  private notifications = inject(NotificationService);

  readonly exportEnCours = signal(false);
  readonly suppressionOuverte = signal(false);
  readonly suppressionEnCours = signal(false);
  readonly motDePasse = signal('');
  readonly erreur = signal<string | null>(null);

  exporter(): void {
    this.exportEnCours.set(true);
    this.auth.exporterDonnees().subscribe({
      next: (fichier) => {
        this.exportEnCours.set(false);
        enregistrerFichier(fichier, `mes-donnees-${new Date().toISOString().slice(0, 10)}.json`);
      },
      error: () => {
        this.exportEnCours.set(false);
        this.notifications.erreur("Le téléchargement n'a pas pu être préparé. Réessayez dans une minute.");
      },
    });
  }

  ouvrirSuppression(): void {
    this.motDePasse.set('');
    this.erreur.set(null);
    this.suppressionOuverte.set(true);
  }

  supprimer(): void {
    if (!this.motDePasse()) { this.erreur.set('Saisissez votre mot de passe.'); return; }
    this.suppressionEnCours.set(true);
    this.auth.supprimerCompte(this.motDePasse()).subscribe({
      next: (rep) => {
        this.auth.clearSession();
        this.notifications.succes(rep.message);
        this.router.navigate(['/']);
      },
      error: (err) => {
        this.suppressionEnCours.set(false);
        this.erreur.set(err?.error?.message ?? 'La suppression a échoué.');
      },
    });
  }
}
