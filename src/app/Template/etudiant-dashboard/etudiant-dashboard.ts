import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { EspaceLayout, LienMenu } from '../../shared/espace-layout/espace-layout';

/**
 * Espace étudiant : utilise la mise en page commune (lot 4).
 */
@Component({
  selector: 'app-etudiant-dashboard',
  imports: [RouterOutlet, EspaceLayout],
  template: `
    <app-espace-layout libelleEspace="Espace candidat" iconeEspace="ri-user-search-line" [liens]="liens">
      <router-outlet />
    </app-espace-layout>
  `,
})
export class EtudiantDashboard {
  readonly liens: LienMenu[] = [
    { route: 'tableau-de-bord', libelle: 'Tableau de bord', icone: 'ri-dashboard-line' },
    { route: 'offres', libelle: 'Trouver une offre', icone: 'ri-search-line' },
    { route: 'candidature', libelle: 'Mes candidatures', icone: 'ri-briefcase-4-line' },
    { route: 'stages', libelle: 'Stages et emplois', icone: 'ri-folder-user-line' },
    { route: 'petits-boulots', libelle: 'Mes petits boulots', icone: 'ri-hand-heart-line' },
    { route: 'profil', libelle: 'Mon profil', icone: 'ri-user-3-line' },
    { route: 'mon-cv', libelle: 'Mon CV', icone: 'ri-file-user-line' },
    { route: 'passeport', libelle: 'Mon passeport', icone: 'ri-passport-line' },
    { route: 'cvtheque', libelle: 'CVthèque', icone: 'ri-user-search-line' },
    { route: 'plus', libelle: 'Plus', icone: 'ri-vip-diamond-line' },
  ];
}
