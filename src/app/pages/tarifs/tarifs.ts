import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { Seo } from '../../shared/seo';
import { EntetePublique } from '../../shared/entete-publique/entete-publique';
import { CartesFormules } from '../../shared/formules/cartes-formules';
import { ParametresService } from '../../services/parametres/parametres-service';
import { AuthService } from '../../services/Auth/auth-service';
import { libelleFormule, montant } from '../../services/abonnement/abonnement-service';
import { AvantagesFormule, TarifsPublics, TarifsService } from '../../services/tarifs/tarifs-service';
import { REGLE_OR } from '../../shared/signalement';

interface LigneComparaison { libelle: string; valeur: (f: AvantagesFormule) => { texte: string; valeurs?: Record<string, number> } }

/**
 * « Nos formules » — page publique /tarifs : cartes, comparaison, packs de crédits,
 * comment payer et questions. Les numéros de paiement ne sont jamais affichés ici.
 */
@Component({
  selector: 'app-tarifs',
  imports: [TPipe, RouterLink, EntetePublique, CartesFormules],
  template: `
    <div class="page-publique page-tarifs">
      <app-entete-publique />
      <main>
        <section class="tete">
          <div class="container">
            <h1>{{ 'Nos formules' | t }}</h1>
            <p class="intro">{{ 'Publiez vos offres gratuitement. Prenez un pass quand vous recrutez davantage ou en équipe.' | t }}</p>
            <p class="promesse"><i class="ri-shield-check-line" aria-hidden="true"></i> {{ 'Candidats : tout est gratuit. On ne paie jamais pour postuler.' | t }}</p>
          </div>
        </section>

        @if (erreur()) {
          <div class="container py-5">
            <p class="alert alert-warning mb-0" role="alert">{{ 'Les formules n\\'ont pas pu être chargées. Réessayez dans un instant.' | t }}
              <button type="button" class="btn btn-link p-0 align-baseline" (click)="charger()">{{ 'Réessayer' | t }}</button></p>
          </div>
        } @else if (tarifs(); as t) {
          <section class="bloc">
            <div class="container"><app-cartes-formules [tarifs]="t" /></div>
          </section>

          <section class="bloc clair" aria-labelledby="titre-comparer">
            <div class="container">
              <h2 id="titre-comparer">{{ 'Comparer les formules' | t }}</h2>
              <div class="table-responsive">
                <table class="comparaison">
                  <caption class="visually-hidden">{{ 'Ce que donne chaque formule' | t }}</caption>
                  <thead>
                    <tr><td></td>@for (f of t.formules; track f.formule) { <th scope="col">{{ libelle(f.formule) | t }}</th> }</tr>
                  </thead>
                  <tbody>
                    @for (l of lignes; track l.libelle) {
                      <tr>
                        <th scope="row">{{ l.libelle | t }}</th>
                        @for (f of t.formules; track f.formule) {
                          @let v = l.valeur(f);
                          <td>{{ v.texte | t: v.valeurs }}</td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <p class="note">{{ 'Petits boulots : non comptés dans les offres ouvertes, quelle que soit la formule.' | t }}</p>
            </div>
          </section>

          @if (t.pass.length || t.packs.length) {
          <section class="bloc" aria-labelledby="titre-prix">
            <div class="container">
              <h2 id="titre-prix">{{ 'Prix' | t }}</h2>
              <div class="grille-prix">
                @if (t.pass.length) {
                <div>
                  <h3>{{ 'Pass' | t }}</h3>
                  <ul class="liste-prix">
                    @for (p of passTries(); track p.formule + p.mois) {
                      <li>
                        <span>{{ libelle(p.formule) | t }}, {{ '{n} mois' | t: { n: p.mois } }}
                          @if (p.credits_inclus > 0) { <small>{{ '{n} crédits inclus' | t: { n: p.credits_inclus } }}</small> }</span>
                        <strong>{{ montant(p.prix, t.devise) }}</strong>
                      </li>
                    }
                  </ul>
                </div>
                }
                @if (t.packs.length) {
                <div>
                  <h3>{{ 'Packs de crédits' | t }}</h3>
                  <ul class="liste-prix">
                    @for (k of t.packs; track k.credits) {
                      <li><span>{{ '{n} crédits' | t: { n: k.credits } }}</span><strong>{{ montant(k.prix, t.devise) }}</strong></li>
                    }
                  </ul>
                  <p class="note">{{ '1 crédit = 1 offre ouverte en plus, ou une mise « À la une ». Valables {n} mois.' | t: { n: t.validite_credits_mois } }}</p>
                </div>
                }
              </div>
            </div>
          </section>
          }

          <section class="bloc clair" aria-labelledby="titre-payer">
            <div class="container">
              <h2 id="titre-payer">{{ 'Comment payer' | t }}</h2>
              <ol class="etapes">
                <li><strong>{{ 'Choisissez un pass ou un pack' | t }}</strong>
                  <span>{{ 'Depuis votre espace entreprise, rubrique « Mon abonnement ».' | t }}</span></li>
                <li><strong>{{ moyens(t) | t }}</strong>
                  <span>{{ 'Le numéro et la référence à indiquer s\\'affichent dans votre espace, une fois connecté.' | t }}</span></li>
                <li><strong>{{ 'Notre équipe active votre pass' | t }}</strong>
                  <span>{{ 'Dès le paiement vérifié. Vous recevez un email de confirmation.' | t }}</span></li>
              </ol>
              <div class="mt-4">
                @if (!auth.estConnecte()) {
                  <a routerLink="/pro/inscription" class="btn btn-foret">{{ 'Créer mon compte entreprise' | t }}</a>
                } @else if (auth.session()?.role === 'entreprise') {
                  <a routerLink="/entreprisedashboard/abonnement" class="btn btn-foret">{{ 'Choisir ce pass' | t }}</a>
                }
              </div>
            </div>
          </section>

          <section class="bloc" aria-labelledby="titre-questions">
            <div class="container">
              <h2 id="titre-questions">{{ 'Questions fréquentes' | t }}</h2>
              <div class="questions">
                @for (q of questions; track q.q) {
                  <details>
                    <summary>{{ q.q | t }}</summary>
                    <p>{{ q.r | t: { plateforme: nomPlateforme() } }}</p>
                  </details>
                }
              </div>
            </div>
          </section>
        } @else {
          <div class="container py-5 text-center" role="status"><span class="spinner-border" aria-hidden="true"></span>
            <span class="visually-hidden">{{ 'Chargement…' | t }}</span></div>
        }
      </main>
    </div>
  `,
  styles: `
    .page-tarifs { background: var(--nj-surface); min-height: 100vh; }
    .tete { background: var(--nj-fond); padding: clamp(2.5rem, 6vw, 4.5rem) 0 clamp(2rem, 4vw, 3rem); }
    h1 { font-family: var(--nj-police-titre); font-weight: 700 !important; font-size: clamp(2rem, 5vw, 3rem); color: var(--nj-encre); margin: 0 0 .75rem; }
    .intro { max-width: 640px; font-size: 1.1rem; color: var(--nj-encre-douce); margin: 0 0 1.25rem; }
    .promesse { display: inline-flex; align-items: center; gap: .5rem; margin: 0; padding: .6rem 1rem; border-radius: 12px;
                background: var(--nj-surface); border: 1px solid var(--nj-bordure);
                font-family: var(--nj-police-titre); font-weight: 700; color: var(--nj-encre); }
    .promesse i { color: var(--nj-lien); font-size: 1.3rem; }
    .bloc { padding: clamp(2.5rem, 5vw, 4rem) 0; }
    .bloc.clair { background: var(--nj-fond); }
    h2 { font-family: var(--nj-police-titre); font-weight: 700 !important; font-size: clamp(1.5rem, 3vw, 2rem); color: var(--nj-encre); margin: 0 0 1.5rem; }
    h3 { font-family: var(--nj-police-titre); font-weight: 700 !important; font-size: 1.2rem; color: var(--nj-encre); margin: 0 0 .75rem; }
    .comparaison { width: 100%; min-width: 560px; border-collapse: collapse; color: var(--nj-encre); }
    .comparaison th, .comparaison td { padding: .85rem .75rem; border-bottom: 1px solid var(--nj-bordure); text-align: left; vertical-align: top; }
    .comparaison thead th { font-family: var(--nj-police-titre); font-size: 1.1rem; }
    .comparaison tbody th { font-weight: 600; color: var(--nj-encre-douce); width: 30%; }
    .note { color: var(--nj-encre-douce); font-size: .95rem; margin: 1rem 0 0; }
    .grille-prix { display: grid; gap: 2rem; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); }
    .liste-prix { list-style: none; padding: 0; margin: 0; }
    .liste-prix li { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; padding: .7rem 0; border-bottom: 1px solid var(--nj-bordure); color: var(--nj-encre); }
    .liste-prix small { display: block; color: var(--nj-encre-douce); }
    .liste-prix strong { font-family: var(--nj-police-titre); white-space: nowrap; }
    .etapes { list-style: none; counter-reset: etape; padding: 0; margin: 0; display: grid; gap: 1rem; max-width: 720px; }
    .etapes li { counter-increment: etape; display: grid; grid-template-columns: 2.5rem 1fr; column-gap: .75rem; color: var(--nj-encre); }
    .etapes li::before { content: counter(etape); grid-row: span 2; width: 2.25rem; height: 2.25rem; display: grid; place-items: center;
                         border-radius: 50%; background: var(--nj-marque); color: var(--nj-sur-marque); font-weight: 700; }
    .etapes span { color: var(--nj-encre-douce); }
    .btn-foret { background: var(--nj-marque); color: var(--nj-sur-marque); border: 1.5px solid var(--nj-marque); border-radius: 999px; padding: .7rem 1.4rem; font-weight: 700; }
    .btn-foret:hover, .btn-foret:focus-visible { background: var(--nj-lien); border-color: var(--nj-lien); color: #fff; }
    :host-context([data-theme="sombre"]) .btn-foret { background: var(--nj-encre); color: var(--nj-fond); border-color: var(--nj-encre); }
    .questions { max-width: 760px; display: grid; gap: .75rem; }
    details { background: var(--nj-fond); border: 1px solid var(--nj-bordure); border-radius: 14px; padding: 1rem 1.25rem; color: var(--nj-encre); }
    summary { font-weight: 700; cursor: pointer; }
    summary:focus-visible { outline: 3px solid var(--nj-lien); outline-offset: 4px; border-radius: 4px; }
    details p { margin: .75rem 0 0; color: var(--nj-encre-douce); }
  `,
})
export class Tarifs implements OnInit {
  private service = inject(TarifsService);
  private seo = inject(Seo);
  private parametres = inject(ParametresService);
  readonly auth = inject(AuthService);
  readonly tarifs = signal<TarifsPublics | null>(null);
  readonly erreur = signal(false);
  readonly montant = montant;
  readonly libelle = libelleFormule;
  readonly nomPlateforme = computed(() => this.parametres.p().nom_plateforme);

  readonly passTries = computed(() => [...(this.tarifs()?.pass ?? [])]
    .filter((p) => p.prix > 0)
    .sort((a, b) => a.formule.localeCompare(b.formule) * -1 || a.mois - b.mois));

  readonly lignes: LigneComparaison[] = [
    { libelle: 'Offres ouvertes en même temps', valeur: (f) => f.offres_ouvertes === null ? { texte: 'Sans limite' } : { texte: '{n}', valeurs: { n: f.offres_ouvertes } } },
    { libelle: 'Membres invités dans l\'équipe', valeur: (f) => ({ texte: '{n}', valeurs: { n: f.membres } }) },
    { libelle: 'Rôles personnalisés', valeur: (f) => ({ texte: f.roles_personnalises ? 'Oui' : 'Non' }) },
    { libelle: 'Modèles de messages', valeur: (f) => ({ texte: '{n}', valeurs: { n: f.modeles_messages ?? 0 } }) },
    { libelle: 'Historique des activités', valeur: (f) => f.historique_jours === null ? { texte: 'Complet' } : { texte: '{n} derniers jours', valeurs: { n: f.historique_jours } } },
    { libelle: 'Export de l\'historique', valeur: (f) => ({ texte: f.export_historique ? 'Oui' : 'Non' }) },
    { libelle: 'Crédits inclus par mois', valeur: (f) => ({ texte: '{n}', valeurs: { n: f.credits_par_mois } }) },
  ];

  readonly questions = [
    { q: 'Les candidats paient-ils quelque chose ?', r: REGLE_OR },
    { q: 'Un pass donne-t-il une priorité sur les candidatures ?', r: 'Non. Un pass donne plus d\'offres, d\'équipe et d\'historique. Il ne change jamais l\'ordre ni le traitement des candidatures.' },
    { q: 'Que se passe-t-il à la fin d\'un pass ?', r: 'Le compte repasse en Gratuit. Rien n\'est supprimé : offres, candidatures et historique restent enregistrés.' },
    { q: 'Peut-on payer par carte bancaire ?', r: 'Pas encore. Le paiement se fait par mobile money, puis notre équipe active le pass.' },
  ];

  ngOnInit(): void {
    const nom = this.parametres.p().nom_plateforme;
    this.seo.definir({
      titre: 'Nos formules et tarifs',
      description: 'Publiez vos offres gratuitement, ou prenez un Pass Pro ou Entreprise pour recruter en équipe. Pour les candidats, tout est gratuit.',
      chemin: '/tarifs',
    }, nom);
    this.charger();
  }

  charger(): void {
    this.erreur.set(false);
    this.service.charger().subscribe({ next: (t) => this.tarifs.set(t), error: () => this.erreur.set(true) });
  }

  /** « Payez par Orange Money ou MTN » selon les moyens configurés */
  moyens(t: TarifsPublics): string {
    const { orange_money, mtn } = t.operateurs;
    if (orange_money && mtn) return 'Payez par Orange Money ou MTN Mobile Money';
    if (orange_money) return 'Payez par Orange Money';
    if (mtn) return 'Payez par MTN Mobile Money';
    return 'Payez par mobile money';
  }
}
