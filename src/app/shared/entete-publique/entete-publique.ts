import { TPipe } from '../preferences/traduction';
import { PreferencesAffichage } from '../preferences/preferences-affichage';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Logo } from '../logo/logo';
import { AuthService } from '../../services/Auth/auth-service';

/**
 * Priorité 2 — en-tête des pages publiques (offre, entreprise, postuler).
 * Un visiteur arrivé par un lien partagé (WhatsApp, LinkedIn) doit pouvoir
 * revenir aux offres ou se connecter sans passer par l'accueil.
 */
@Component({
  selector: 'app-entete-publique',
  // Point 2 : le serveur ne connaît pas la session ; le navigateur redessine l'entête
  host: { ngSkipHydration: 'true' },
  imports: [TPipe, PreferencesAffichage, RouterLink, Logo],
  template: `
    <header class="entete-publique">
      <a routerLink="/" class="logo" [aria-label]="'Accueil' | t"><app-logo /></a>
      <nav class="liens">
        <app-preferences-affichage />
        <a routerLink="/" fragment="stages" class="lien"><i class="ri-search-line"></i><span>{{ 'Toutes les offres' | t }}</span></a>
        @if (!auth.estConnecte()) {
          <a routerLink="/connexion" class="btn btn-success btn-sm fw-semibold">{{ 'Se connecter' | t }}</a>
        } @else {
          <a [routerLink]="espace()" class="btn btn-success btn-sm fw-semibold">{{ 'Mon espace' | t }}</a>
        }
      </nav>
    </header>
  `,
  styles: `
    /* Même barre que l'accueil : fond Brume, logo et liens en Forêt, bouton or */
    .entete-publique { display: flex; justify-content: space-between; align-items: center; gap: 1rem;
                       padding: .8rem clamp(1rem, 3vw, 2rem); background: var(--nj-fond); border-bottom: 1px solid var(--nj-bordure); }
    .logo { color: var(--nj-encre); font-size: 1.35rem; text-decoration: none; --gs-accent: var(--nj-lien); }
    .liens { display: flex; align-items: center; gap: 1rem; }
    .lien { color: var(--nj-encre); font-size: .98rem; text-decoration: none; display: inline-flex; gap: .3rem; align-items: center; }
    .lien:hover { color: var(--nj-lien); text-decoration: underline; text-underline-offset: 4px; }
    .btn { padding: .5rem 1.1rem; font-size: .95rem; white-space: nowrap; }
    /* Téléphone : tout tient sur une ligne, sans défilement horizontal */
    @media (max-width: 480px) {
      .entete-publique { gap: .5rem; padding: .6rem .75rem; }
      .logo { font-size: 1.1rem; min-width: 0; }
      .liens { gap: .4rem; }
      .lien span { display: none; }
      .btn { padding: .45rem .75rem; font-size: .9rem; }
    }
    @media (max-width: 380px) { .lien { display: none; } }
  `,
})
export class EntetePublique {
  readonly auth = inject(AuthService);

  espace(): string {
    const role = this.auth.session()?.role;
    return role === 'admin' ? '/admin' : role === 'entreprise' ? '/entreprisedashboard' : '/dashboardetudiant';
  }
}
