import { TPipe } from '../preferences/traduction';
import { PreferencesAffichage } from '../preferences/preferences-affichage';
import { Component, inject, input, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { Logo } from '../logo/logo';
import { Confirmation } from '../confirmation/confirmation';
import { pageConnexionDuRole } from '../connexion';
import { comportementMenuMobile } from '../menu-mobile';

/** Un lien du menu latéral. "fragment" permet de viser une section (ex. accueil#stages). */
export interface LienMenu {
  route: string;
  libelle: string;
  icone: string;
  fragment?: string;
  /** Lien actif seulement si l'URL correspond exactement */
  exact?: boolean;
  /** Pastille (ex. messages non lus) : cachée à 0 */
  compteur?: number;
}

/**
 * Mise en page commune aux espaces connectés (étudiant, entreprise, admin) :
 * menu latéral aux couleurs du thème, lien actif mis en évidence, menu
 * repliable sur mobile, déconnexion. Le contenu de la page est projeté :
 *
 *   <app-espace-layout libelleEspace="Espace entreprise" iconeEspace="ri-building-line" [liens]="liens">
 *     <router-outlet />
 *   </app-espace-layout>
 *
 * Lot 4 : avant, chaque espace avait son propre menu (sombre, violet,
 * icônes différentes ou non chargées). Une seule implémentation = un seul
 * endroit à maintenir et une identité visuelle cohérente.
 */
@Component({
  selector: 'app-espace-layout',
  imports: [TPipe, PreferencesAffichage, RouterLink, RouterLinkActive, Logo, Confirmation],
  templateUrl: './espace-layout.html',
  styleUrl: './espace-layout.css'
})
export class EspaceLayout {
  private authService = inject(AuthService);
  private router = inject(Router);
  private notifications = inject(NotificationService);

  readonly libelleEspace = input.required<string>();
  readonly iconeEspace = input('ri-user-line');
  readonly liens = input.required<LienMenu[]>();

  readonly session = this.authService.session;
  readonly menuOuvert = signal(false);
  /** Fenêtre "Se déconnecter ?" ouverte, et déconnexion en cours */
  readonly confirmationDeconnexion = signal(false);

  /** Conditions d'utilisation à accepter (nouvelle version ou compte créé avant) */
  readonly conditionsAAccepter = this.authService.conditionsAAccepter;
  readonly cguCochee = signal(false);
  readonly acceptationEnCours = signal(false);

  accepterConditions(): void {
    this.acceptationEnCours.set(true);
    this.authService.accepterConditions().subscribe({
      next: () => this.acceptationEnCours.set(false),
      error: () => {
        this.acceptationEnCours.set(false);
        this.notifications.erreur("L'acceptation n'a pas pu être enregistrée. Réessayez.");
      },
    });
  }
  readonly deconnexionEnCours = signal(false);

  constructor() {
    // Mobile : page bloquée derrière le menu ouvert, Échap pour le fermer
    comportementMenuMobile(this.menuOuvert, '.btn-menu');
    // Le menu se ferme aussi après un changement de page (bouton Retour du téléphone)
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.fermerMenu());
  }

  fermerMenu(): void {
    this.menuOuvert.set(false);
  }

  /** Le bouton du menu demande d'abord confirmation (évite les déconnexions par erreur, surtout sur mobile). */
  demanderDeconnexion(): void {
    this.fermerMenu();
    this.confirmationDeconnexion.set(true);
  }

  onLogout(): void {
    if (this.deconnexionEnCours()) return;
    this.deconnexionEnCours.set(true);
    // Après la déconnexion : le candidat revient sur le site public, l'entreprise
    // et l'admin sur leur propre page de connexion (rôle lu avant l'effacement).
    const role = this.authService.getRole();
    const destination = role === 'entreprise' || role === 'admin' ? pageConnexionDuRole(role) : '/';
    // La session locale est nettoyée même si l'API ne répond pas (AuthService.logout)
    this.authService.logout().subscribe({ error: () => {} }).add(() => {
      this.deconnexionEnCours.set(false);
      this.confirmationDeconnexion.set(false);
      this.notifications.info('Vous êtes déconnecté. À bientôt !');
      this.router.navigate([destination]);
    });
  }
}
