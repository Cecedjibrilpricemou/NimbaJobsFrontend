import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { EspaceLayout, LienMenu } from '../../shared/espace-layout/espace-layout';
import { AuthService } from '../../services/Auth/auth-service';

/**
 * Espace entreprise : mise en page commune (lot 4).
 * Remplace l'ancien menu sombre/violet (Tailwind + icônes Material chargées
 * depuis Google à chaque affichage) et le faux champ "Search..." inactif.
 */
@Component({
  selector: 'app-entreprise-dashboard',
  imports: [RouterOutlet, EspaceLayout],
  template: `
    <app-espace-layout libelleEspace="Espace entreprise" iconeEspace="ri-building-2-line" [liens]="liens()">
      <router-outlet />
    </app-espace-layout>
  `,
})
export class EntrepriseDashboard {
  private auth = inject(AuthService);
  private readonly dossier: LienMenu = { route: 'dossier', libelle: 'Mon dossier', icone: 'ri-shield-check-line' };

  /** KYC : tant que le compte n'est pas validé, seul "Mon dossier" est accessible. */
  readonly liens = computed<LienMenu[]>(() => this.auth.entrepriseValidee() ? [
    { route: 'dashboard', libelle: 'Tableau de bord', icone: 'ri-dashboard-line' },
    { route: 'offre', libelle: 'Mes offres', icone: 'ri-briefcase-4-line' },
    { route: 'ajoutoffre', libelle: 'Publier une offre', icone: 'ri-add-circle-line' },
    { route: 'listecandidature', libelle: 'Candidatures reçues', icone: 'ri-team-line' },
    { route: 'petits-boulots', libelle: 'Petits boulots', icone: 'ri-hand-heart-line' },
    { route: 'stages', libelle: 'Recrues', icone: 'ri-folder-user-line' },
    { route: 'abonnement', libelle: 'Mon abonnement', icone: 'ri-vip-crown-line' },
    { route: 'parametre', libelle: 'Paramètres', icone: 'ri-settings-3-line' },
    this.dossier,
  ] : [this.dossier]);
}
