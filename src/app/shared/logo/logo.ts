import { Component, inject, input } from '@angular/core';
import { ParametresService } from '../../services/parametres/parametres-service';

/**
 * Logo de la plateforme, utilisé partout (accueil, menus, connexion...).
 * Affiche l'image envoyée par l'admin si elle existe, sinon l'icône
 * par défaut ; le nom vient des paramètres (Admin > Paramètres).
 *
 *   <app-logo />                       logo + nom
 *   <app-logo [afficherNom]="false" /> logo seul
 */
@Component({
  selector: 'app-logo',
  template: `
    @if (parametres.logoUrl(); as url) {
      <img [src]="url" [alt]="afficherNom() ? '' : parametres.p().nom_plateforme" class="logo-image" [style.height.px]="hauteur()">
    } @else {
      <i class="ri-registered-fill logo-icone" aria-hidden="true"></i>
    }
    @if (afficherNom()) { <span>{{ parametres.p().nom_plateforme }}</span> }
  `,
  styles: `
    :host { display: inline-flex; align-items: center; gap: .45rem; font-family: var(--nj-police-titre); font-weight: 700; }
    .logo-icone { color: var(--gs-accent); }
    .logo-image { width: auto; max-width: 160px; object-fit: contain; border-radius: 6px; }
  `,
})
export class Logo {
  readonly parametres = inject(ParametresService);
  readonly afficherNom = input(true);
  /** Hauteur de l'image du logo (px) */
  readonly hauteur = input(32);
}
