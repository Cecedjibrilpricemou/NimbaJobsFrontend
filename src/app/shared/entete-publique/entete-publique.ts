import { TPipe } from '../preferences/traduction';
import { PreferencesAffichage } from '../preferences/preferences-affichage';
import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { comportementMenuMobile } from '../menu-mobile';
import { Logo } from '../logo/logo';
import { AuthService } from '../../services/Auth/auth-service';

/**
 * Priorité 2 — en-tête des pages publiques (offre, entreprise, postuler).
 * Un visiteur arrivé par un lien partagé (WhatsApp, LinkedIn) doit pouvoir
 * revenir aux offres ou se connecter sans passer par l'accueil.
 * Sur téléphone (moins de 576 px), les liens passent dans un menu, comme sur l'accueil.
 */
@Component({
  selector: 'app-entete-publique',
  // Point 2 : le serveur ne connaît pas la session ; le navigateur redessine l'entête
  host: { ngSkipHydration: 'true' },
  imports: [TPipe, PreferencesAffichage, RouterLink, Logo],
  template: `
    <header class="entete-publique">
      <a routerLink="/" class="logo" [aria-label]="'Accueil' | t"><app-logo /></a>
      <nav class="liens" [attr.aria-label]="'Navigation' | t">
        <app-preferences-affichage />
        <a routerLink="/" fragment="stages" class="lien"><i class="ri-search-line"></i><span>{{ 'Toutes les offres' | t }}</span></a>
        <a routerLink="/tarifs" class="lien"><i class="ri-price-tag-3-line"></i><span>{{ 'Tarifs' | t }}</span></a>
        @if (!auth.estConnecte()) {
          <a routerLink="/connexion" class="btn btn-success btn-sm fw-semibold">{{ 'Se connecter' | t }}</a>
        } @else {
          <a [routerLink]="espace()" class="btn btn-success btn-sm fw-semibold">{{ 'Mon espace' | t }}</a>
        }
      </nav>
      <button type="button" class="btn-burger" (click)="menuOuvert.set(!menuOuvert())"
        [attr.aria-expanded]="menuOuvert()" aria-controls="menu-public"
        [aria-label]="(menuOuvert() ? 'Fermer le menu' : 'Menu') | t">
        <i [class]="menuOuvert() ? 'ri-close-line' : 'ri-menu-line'" aria-hidden="true"></i>
      </button>

      @if (menuOuvert()) {
        <div id="menu-public" class="menu-public">
          <a routerLink="/" fragment="stages" class="lien-menu" (click)="menuOuvert.set(false)">
            <i class="ri-search-line" aria-hidden="true"></i> {{ 'Toutes les offres' | t }}</a>
          <a routerLink="/tarifs" class="lien-menu" (click)="menuOuvert.set(false)">
            <i class="ri-price-tag-3-line" aria-hidden="true"></i> {{ 'Tarifs' | t }}</a>
          <div class="py-1"><app-preferences-affichage /></div>
          <div class="d-grid gap-2 mt-2">
            @if (!auth.estConnecte()) {
              <a routerLink="/connexion" class="btn btn-success fw-semibold" (click)="menuOuvert.set(false)">{{ 'Se connecter' | t }}</a>
              <a routerLink="/InscriptionEtudiant" class="btn btn-contour fw-semibold" (click)="menuOuvert.set(false)">{{ 'Créer un compte candidat' | t }}</a>
            } @else {
              <a [routerLink]="espace()" class="btn btn-success fw-semibold" (click)="menuOuvert.set(false)">{{ 'Mon espace' | t }}</a>
            }
          </div>
        </div>
      }
    </header>
    @if (menuOuvert()) {
      <div class="voile-menu" (click)="menuOuvert.set(false)"></div>
    }
  `,
  styles: `
    /* Même barre que l'accueil : fond Brume, logo et liens en Forêt, bouton or */
    .entete-publique { position: relative; z-index: 1030; display: flex; justify-content: space-between; align-items: center; gap: 1rem;
                       padding: .8rem clamp(1rem, 3vw, 2rem); background: var(--nj-fond); border-bottom: 1px solid var(--nj-bordure); }
    .logo { color: var(--nj-encre); font-size: 1.35rem; text-decoration: none; --gs-accent: var(--nj-lien); }
    .liens { display: flex; align-items: center; gap: 1rem; }
    .lien { color: var(--nj-encre); font-size: .98rem; text-decoration: none; display: inline-flex; gap: .3rem; align-items: center; }
    .lien:hover { color: var(--nj-lien); text-decoration: underline; text-underline-offset: 4px; }
    .btn { padding: .5rem 1.1rem; font-size: .95rem; white-space: nowrap; }
    /* Bouton et menu du téléphone : cachés sur les écrans plus larges */
    .btn-burger, .menu-public, .voile-menu { display: none; }
    @media (max-width: 575.98px) {
      .entete-publique { padding: .5rem .5rem .5rem 1rem; }
      .logo { font-size: 1.2rem; min-width: 0; }
      .liens { display: none; }
      .btn-burger { width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 10px;
                    background: none; color: var(--nj-encre); font-size: 1.7rem; line-height: 1; }
      @media (hover: hover) { .btn-burger:hover { background: var(--nj-surface); } }
      .btn-burger:focus-visible, .lien-menu:focus-visible { outline: 3px solid var(--nj-lien); outline-offset: 2px; }
      .menu-public { display: flex; flex-direction: column; gap: .25rem; position: absolute; top: 100%; left: 0; right: 0;
                     max-height: calc(100dvh - 62px); overflow-y: auto; overscroll-behavior: contain;
                     padding: .75rem 1rem calc(1rem + env(safe-area-inset-bottom));
                     background: var(--nj-fond); border-bottom: 1px solid var(--nj-bordure); }
      .lien-menu { display: flex; align-items: center; gap: .6rem; padding: .7rem .5rem; border-radius: 8px;
                   color: var(--nj-encre); text-decoration: none; }
      .lien-menu i { color: var(--nj-lien); }
      .lien-menu:hover { background: var(--nj-surface); }
      .menu-public .btn { padding: .65rem 1rem; font-size: 1rem; }
      .btn-contour { background: transparent; color: var(--nj-encre); border: 1.5px solid var(--nj-encre); }
      .btn-contour:hover { background: var(--nj-encre); color: var(--nj-fond); }
      .voile-menu { display: block; position: fixed; inset: 0; z-index: 1029; background: rgba(10, 21, 18, .5); }
    }
  `,
})
export class EntetePublique {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly menuOuvert = signal(false);

  constructor() {
    // Page bloquée derrière le menu ouvert, Échap pour le fermer
    comportementMenuMobile(this.menuOuvert, '.btn-burger');
    // Fermé après un changement de page (bouton Retour du téléphone)
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.menuOuvert.set(false));
  }

  espace(): string {
    const role = this.auth.session()?.role;
    return role === 'admin' ? '/admin' : role === 'entreprise' ? '/entreprisedashboard' : '/dashboardetudiant';
  }
}
