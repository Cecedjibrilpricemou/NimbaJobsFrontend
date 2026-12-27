import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { EspaceLayout, LienMenu } from '../../shared/espace-layout/espace-layout';

/** Espace administrateur : mise en page commune (lot 4). */
@Component({
  selector: 'app-admin',
  imports: [RouterOutlet, EspaceLayout],
  template: `
    <app-espace-layout libelleEspace="Administration" iconeEspace="ri-shield-user-line" [liens]="liens">
      <router-outlet />
    </app-espace-layout>
  `,
})
export class Admin {
  readonly liens: LienMenu[] = [
    { route: 'dashboardadmin', libelle: 'Tableau de bord', icone: 'ri-dashboard-line' },
    { route: 'impact', libelle: 'Impact', icone: 'ri-line-chart-line' },
    { route: 'listeentreprise', libelle: 'Entreprises', icone: 'ri-building-2-line' },
    { route: 'listeetudiant', libelle: 'Candidats', icone: 'ri-graduation-cap-line' },
    { route: 'offre', libelle: 'Offres', icone: 'ri-briefcase-4-line' },
    { route: 'publier-offre', libelle: 'Publier une offre', icone: 'ri-add-circle-line' },
    { route: 'candidature', libelle: 'Candidatures', icone: 'ri-team-line' },
    { route: 'signalements', libelle: 'Signalements', icone: 'ri-flag-line' },
    { route: 'identites', libelle: 'Identités', icone: 'ri-shield-user-line' },
    { route: 'abonnements', libelle: 'Abonnements', icone: 'ri-vip-crown-line' },
    { route: 'tarifs', libelle: 'Tarifs', icone: 'ri-price-tag-3-line' },
    { route: 'plus', libelle: 'Plus', icone: 'ri-vip-diamond-line' },
    { route: 'etablissements', libelle: 'Établissements', icone: 'ri-school-line' },
    { route: 'avis', libelle: 'Avis', icone: 'ri-star-smile-line' },
    { route: 'message', libelle: 'Messages', icone: 'ri-mail-line' },
    { route: 'parametre', libelle: 'Paramètres', icone: 'ri-settings-3-line' },
  ];
}
