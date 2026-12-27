import { Component, computed, inject, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { EspaceLayout, LienMenu } from '../../shared/espace-layout/espace-layout';
import { AuthService } from '../../services/Auth/auth-service';
import { TPipe } from '../../shared/preferences/traduction';

/**
 * Espace entreprise : mise en page commune (lot 4).
 * Remplace l'ancien menu sombre/violet (Tailwind + icônes Material chargées
 * depuis Google à chaque affichage) et le faux champ "Search..." inactif.
 */
@Component({
  selector: 'app-entreprise-dashboard',
  imports: [RouterOutlet, EspaceLayout, TPipe],
  styles: `.bandeau-lecture { display: flex; gap: .5rem; align-items: flex-start; padding: .7rem 1rem; border-radius: 12px; margin-bottom: 1rem;
                             background: var(--nj-info-fond); color: var(--gs-texte); } .bandeau-lecture i { color: var(--nj-info); }`,
  template: `
    <app-espace-layout libelleEspace="Espace entreprise" iconeEspace="ri-building-2-line" [liens]="liens()">
      @if (auth.lectureSeule()) {
      <p class="bandeau-lecture" role="status"><i class="ri-eye-line" aria-hidden="true"></i>
        {{ 'Votre accès est en lecture seule : vous pouvez consulter, mais pas modifier. Le propriétaire du compte peut vous rendre vos droits.' | t }}</p>
      }
      <router-outlet />
    </app-espace-layout>
  `,
})
export class EntrepriseDashboard implements OnInit {
  readonly auth = inject(AuthService);
  private readonly dossier: LienMenu = { route: 'dossier', libelle: 'Mon dossier', icone: 'ri-shield-check-line' };

  /**
   * KYC : tant que le compte n'est pas validé, seul "Mon dossier" est accessible.
   * Lot 4.1 : un membre ne voit que les pages permises par son rôle.
   */
  readonly liens = computed<LienMenu[]>(() => {
    if (!this.auth.entrepriseValidee()) return [this.dossier];
    this.auth.droits(); // recalcul quand les droits changent
    const liens: (LienMenu | false)[] = [
      { route: 'dashboard', libelle: 'Tableau de bord', icone: 'ri-dashboard-line' },
      { route: 'offre', libelle: 'Mes offres', icone: 'ri-briefcase-4-line' },
      this.auth.peutAgir('offres') && { route: 'ajoutoffre', libelle: 'Publier une offre', icone: 'ri-add-circle-line' },
      this.auth.peut('candidatures') && { route: 'listecandidature', libelle: 'Candidatures reçues', icone: 'ri-team-line' },
      this.auth.peut('decider') && { route: 'modeles', libelle: 'Modèles de messages', icone: 'ri-chat-quote-line' },
      this.auth.peut('candidatures') && { route: 'cvtheque', libelle: 'CVthèque', icone: 'ri-user-search-line' },
      { route: 'petits-boulots', libelle: 'Petits boulots', icone: 'ri-hand-heart-line' },
      { route: 'stages', libelle: 'Recrues', icone: 'ri-folder-user-line' },
      this.auth.estCabinet() && this.auth.peut('mandats') && { route: 'cabinet', libelle: 'Tableau du cabinet', icone: 'ri-dashboard-3-line' },
      this.auth.estCabinet() && this.auth.peut('mandats') && { route: 'mandats', libelle: 'Mandats', icone: 'ri-file-list-3-line' },
      this.auth.peut('bureau') && { route: 'bureau', libelle: 'Bureau', icone: 'ri-briefcase-2-line' },
      this.auth.peut('membres') && { route: 'membres', libelle: 'Membres', icone: 'ri-group-line' },
      this.auth.peut('historique') && { route: 'historique', libelle: 'Historique', icone: 'ri-history-line' },
      this.auth.peut('abonnement') && { route: 'abonnement', libelle: 'Mon abonnement', icone: 'ri-vip-crown-line' },
      { route: 'parametre', libelle: 'Paramètres', icone: 'ri-settings-3-line' },
      this.auth.peut('profil') && this.dossier,
    ];
    return liens.filter((l): l is LienMenu => !!l);
  });

  ngOnInit(): void {
    // Droits à jour (rôle changé ou lecture seule depuis la dernière connexion)
    if (this.auth.entrepriseValidee()) this.auth.chargerDroits();
  }
}
