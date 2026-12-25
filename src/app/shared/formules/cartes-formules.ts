import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TPipe } from '../preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { libelleFormule, montant } from '../../services/abonnement/abonnement-service';
import { AvantagesFormule, TarifsPublics } from '../../services/tarifs/tarifs-service';

/**
 * « Nos formules » : les 3 cartes (Gratuit, Pass Pro, Pass Entreprise),
 * sur l'accueil et sur /tarifs. Prix lus dans le back-office : sans prix fixé,
 * seuls les avantages s'affichent. Jamais de numéro de paiement ici.
 */
@Component({
  selector: 'app-cartes-formules',
  // Le serveur ne connaît pas la session : boutons redessinés par le navigateur
  host: { ngSkipHydration: 'true' },
  imports: [TPipe, RouterLink],
  template: `
    <div class="cartes-formules">
      @for (f of tarifs().formules; track f.formule) {
        <article class="carte-formule" [class.sombre]="f.formule === 'pro'" [attr.aria-labelledby]="'formule-' + f.formule">
          <h3 [id]="'formule-' + f.formule">{{ libelle(f.formule) | t }}</h3>

          @if (f.formule === 'gratuit') {
            <p class="prix"><span class="montant">{{ montant(0, tarifs().devise) }}</span><span class="duree">{{ 'sans durée limite' | t }}</span></p>
          } @else if (prix(f.formule).length) {
            <ul class="prix-pass" [attr.aria-label]="'Prix' | t">
              @for (p of prix(f.formule); track p.mois) {
                <li><span class="duree">{{ '{n} mois' | t: { n: p.mois } }}</span><span class="montant">{{ montant(p.prix, tarifs().devise) }}</span></li>
              }
            </ul>
          }

          <ul class="avantages">
            @for (a of avantages(f); track a) { <li><i class="ri-check-line" aria-hidden="true"></i> <span>{{ a.texte | t: a.valeurs }}</span></li> }
          </ul>

          <div class="action">
            @if (!auth.estConnecte()) {
              <a routerLink="/pro/inscription" class="btn" [class.btn-or]="f.formule === 'pro'" [class.btn-foret]="f.formule !== 'pro'">{{ 'Créer mon compte entreprise' | t }}</a>
            } @else if (role() === 'entreprise') {
              @if (f.formule === 'gratuit') {
                <a routerLink="/entreprisedashboard" class="btn btn-contour">{{ 'Mon espace' | t }}</a>
              } @else {
                <a routerLink="/entreprisedashboard/abonnement" class="btn" [class.btn-or]="f.formule === 'pro'" [class.btn-foret]="f.formule !== 'pro'">{{ 'Choisir ce pass' | t }}</a>
              }
            }
          </div>
        </article>
      }
    </div>
  `,
  styles: `
    .cartes-formules { display: grid; gap: 1.25rem; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: stretch; }
    .carte-formule { display: flex; flex-direction: column; padding: 2rem; border-radius: 20px; background: var(--nj-fond);
                     border: 1px solid var(--nj-bordure); color: var(--nj-encre); }
    .carte-formule h3 { font-family: var(--nj-police-titre); font-size: 1.45rem; font-weight: 700 !important; margin: 0 0 1rem; color: inherit; }
    .prix { display: flex; flex-direction: column; margin: 0 0 1.5rem; }
    .prix .montant { font-family: var(--nj-police-titre); font-size: 2rem; font-weight: 700; line-height: 1.1; }
    .prix .duree, .prix-pass .duree { color: var(--nj-encre-douce); font-size: .95rem; }
    .prix-pass { list-style: none; padding: 0; margin: 0 0 1.5rem; display: grid; gap: .35rem; }
    .prix-pass li { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem;
                    padding-bottom: .35rem; border-bottom: 1px solid var(--nj-bordure); }
    .prix-pass .montant { font-family: var(--nj-police-titre); font-size: 1.25rem; font-weight: 700; white-space: nowrap; }
    .avantages { list-style: none; padding: 0; margin: 0 0 1.75rem; display: grid; gap: .7rem; }
    .avantages li { display: flex; gap: .55rem; font-size: 1rem; line-height: 1.45; }
    .avantages i { flex-shrink: 0; color: var(--nj-lien); font-size: 1.15rem; line-height: 1.3; }
    .action { margin-top: auto; }
    .action:empty { display: none; }
    .btn { display: inline-block; width: 100%; padding: .7rem 1.1rem; border-radius: 999px; font-weight: 700; text-align: center; text-decoration: none; }
    .btn-or { background: var(--nj-or); color: var(--nj-sur-or); border: 1.5px solid var(--nj-or); }
    .btn-or:hover, .btn-or:focus-visible { background: var(--nj-or-survol); border-color: var(--nj-or-survol); color: var(--nj-sur-or); }
    .btn-foret { background: var(--nj-marque); color: var(--nj-sur-marque); border: 1.5px solid var(--nj-marque); }
    .btn-foret:hover, .btn-foret:focus-visible { background: var(--nj-lien); border-color: var(--nj-lien); color: #fff; }
    :host-context([data-theme="sombre"]) .btn-foret { background: var(--nj-encre); color: var(--nj-fond); border-color: var(--nj-encre); }
    .btn-contour { background: transparent; color: var(--nj-encre); border: 1.5px solid var(--nj-encre); }
    .btn-contour:hover { background: var(--nj-encre); color: var(--nj-fond); }
    .btn:focus-visible { outline: 3px solid var(--nj-lien); outline-offset: 2px; }

    /* Pass Pro : carte Forêt, comme la carte entreprises de l'accueil */
    .carte-formule.sombre { background: var(--nj-marque); border-color: transparent; color: var(--nj-sur-marque); }
    .carte-formule.sombre .duree { color: var(--nj-sur-marque-doux); }
    .carte-formule.sombre .prix-pass li { border-color: color-mix(in srgb, var(--nj-sur-marque) 22%, transparent); }
    .carte-formule.sombre .avantages i { color: var(--nj-or); }

    @media (max-width: 991.98px) { .cartes-formules { grid-template-columns: minmax(0, 1fr); max-width: 560px; margin: 0 auto; } }
    @media (max-width: 575.98px) { .carte-formule { padding: 1.5rem; } }
  `,
})
export class CartesFormules {
  readonly tarifs = input.required<TarifsPublics>();
  readonly auth = inject(AuthService);
  readonly role = computed(() => this.auth.session()?.role ?? null);
  readonly montant = montant;
  readonly libelle = libelleFormule;

  /** Prix fixés pour ce pass, du plus court au plus long */
  prix(formule: string) {
    return this.tarifs().pass.filter((p) => p.formule === formule && p.prix > 0).sort((a, b) => a.mois - b.mois);
  }

  avantages(f: AvantagesFormule): { texte: string; valeurs?: Record<string, number> }[] {
    const liste: { texte: string; valeurs?: Record<string, number> }[] = [];
    liste.push(f.offres_ouvertes === null
      ? { texte: 'Offres ouvertes sans limite' }
      : { texte: '{n} offres ouvertes en même temps', valeurs: { n: f.offres_ouvertes } });
    // Membres invités en plus du propriétaire du compte
    liste.push(f.membres === 1
      ? { texte: '1 membre invité dans l\'équipe' }
      : { texte: '{n} membres invités dans l\'équipe', valeurs: { n: f.membres } });
    liste.push(f.historique_jours === null
      ? { texte: 'Historique complet, avec export' }
      : { texte: 'Historique des {n} derniers jours', valeurs: { n: f.historique_jours } });
    if (f.credits_par_mois > 0) liste.push({ texte: '{n} crédits inclus par mois', valeurs: { n: f.credits_par_mois } });
    if (f.roles_personnalises) liste.push({ texte: 'Rôles personnalisés' });
    if (f.modeles_messages) liste.push({ texte: '{n} modèles de messages', valeurs: { n: f.modeles_messages } });
    if (f.formule === 'gratuit') liste.push({ texte: 'Petits boulots non comptés' });
    return liste;
  }
}
