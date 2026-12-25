import { Component, computed, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate, formatNumber } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { EntetePublique } from '../../shared/entete-publique/entete-publique';
import { ParametresService } from '../../services/parametres/parametres-service';
import { ImpactPublic, ImpactService } from '../../services/impact/impact-service';
import { Seo } from '../../shared/seo';

/**
 * Lot 12 : rapport d'impact public. Des chiffres d'ensemble calculés par l'API,
 * petits groupes regroupés, jamais de nom. Page publiée quand l'admin l'active.
 */
@Component({
  selector: 'app-impact',
  imports: [TPipe, RouterLink, EntetePublique],
  template: `
    <div class="page-publique">
      <app-entete-publique />
      <main class="container py-4 py-md-5" style="max-width: 980px">
        @if (impact(); as i) {
          <h1 class="gs-titre-page">{{ 'Notre impact' | t }}</h1>
          <p class="gs-sous-titre">
            @if (i.depuis_le) { {{ 'Ce que la plateforme a produit depuis le {d}. Des chiffres d\\'ensemble, jamais de nom.' | t: { d: date(i.depuis_le) } }} }
            @else { {{ 'Des chiffres d\\'ensemble, jamais de nom.' | t }} }
          </p>

          <section class="une" aria-labelledby="titre-places">
            <p class="chiffre-une" data-test="impact-places">{{ nombre(i.chiffres.personnes_placees) }}</p>
            <p id="titre-places" class="libelle-une">{{ 'personnes ont trouvé un stage, un emploi ou une mission grâce à la plateforme' | t }}</p>
            @if (i.chiffres.femmes_placees_pct !== null) {
              <p class="detail-une">{{ 'dont {p} % de femmes' | t: { p: i.chiffres.femmes_placees_pct } }}</p>
            }
          </section>

          <div class="tuiles">
            <div class="gs-carte tuile"><span class="chiffre">{{ nombre(i.chiffres.candidats_inscrits) }}</span><span>{{ 'candidats inscrits' | t }}</span></div>
            <div class="gs-carte tuile"><span class="chiffre">{{ nombre(i.chiffres.entreprises_verifiees) }}</span><span>{{ 'entreprises vérifiées' | t }}</span></div>
            <div class="gs-carte tuile"><span class="chiffre">{{ nombre(i.chiffres.offres_publiees) }}</span><span>{{ 'offres publiées' | t }}</span></div>
            <div class="gs-carte tuile"><span class="chiffre">{{ nombre(i.chiffres.candidatures) }}</span><span>{{ 'candidatures envoyées' | t }}</span></div>
            <div class="gs-carte tuile"><span class="chiffre">{{ nombre(i.chiffres.experiences_verifiees) }}</span><span>{{ 'expériences confirmées par un employeur' | t }}</span></div>
            <div class="gs-carte tuile"><span class="chiffre">{{ nombre(i.chiffres.petits_boulots_termines) }}</span><span>{{ 'petits boulots menés à bien' | t }}</span></div>
          </div>

          <section class="gs-carte p-3 p-md-4 mb-3" aria-labelledby="titre-respect">
            <h2 id="titre-respect" class="titre-bloc">{{ 'Le respect des candidats' | t }}</h2>
            <div class="respect">
              <div>
                <p class="chiffre">{{ i.chiffres.taux_reponse === null ? '—' : i.chiffres.taux_reponse + ' %' }}</p>
                <p class="aide mb-0">{{ 'des candidatures reçoivent une vraie réponse de l\\'entreprise (sur 12 mois, après 10 jours)' | t }}</p>
              </div>
              <div>
                <p class="chiffre">{{ i.chiffres.delai_moyen_jours === null ? '—' : ('{n} jours' | t: { n: i.chiffres.delai_moyen_jours }) }}</p>
                <p class="aide mb-0">{{ 'en moyenne entre la candidature et l\\'acceptation' | t }}</p>
              </div>
            </div>
          </section>

          <section class="gs-carte p-3 p-md-4 mb-3" aria-labelledby="titre-mois">
            <h2 id="titre-mois" class="titre-bloc">{{ 'Personnes placées, mois par mois' | t }}</h2>
            <div class="courbe" data-test="impact-mois" role="img" [attr.aria-label]="'Personnes placées sur les 12 derniers mois' | t">
              @for (m of i.evolution; track m.mois) {
                <div class="colonne" [title]="mois(m.mois) + ' : ' + m.placements">
                  <span class="valeur">{{ m.placements || '' }}</span>
                  <span class="barre" [style.height.%]="hauteur(m.placements)"></span>
                  <span class="etiquette">{{ moisCourt(m.mois) }}</span>
                </div>
              }
            </div>
            <details class="mt-2">
              <summary>{{ 'Voir le tableau' | t }}</summary>
              <table class="table table-sm mt-2 mb-0">
                <thead><tr><th>{{ 'Mois' | t }}</th><th class="text-end">{{ 'Candidatures' | t }}</th><th class="text-end">{{ 'Personnes placées' | t }}</th></tr></thead>
                <tbody>
                  @for (m of i.evolution; track m.mois) {
                    <tr><td>{{ mois(m.mois) }}</td><td class="text-end">{{ m.candidatures }}</td><td class="text-end">{{ m.placements }}</td></tr>
                  }
                </tbody>
              </table>
            </details>
          </section>

          @if (i.par_pays.length) {
            <section class="gs-carte p-3 p-md-4 mb-3" aria-labelledby="titre-pays">
              <h2 id="titre-pays" class="titre-bloc">{{ 'Où les personnes ont été placées' | t }}</h2>
              <ul class="barres" data-test="impact-pays">
                @for (p of i.par_pays; track p.libelle) {
                  <li>
                    <span class="nom">{{ p.libelle | t }}</span>
                    <span class="piste"><span class="plein" [style.width.%]="part(p.total)"></span></span>
                    <span class="total">{{ p.total }}</span>
                  </li>
                }
              </ul>
            </section>
          }

          <section class="methode" aria-labelledby="titre-methode">
            <h2 id="titre-methode" class="titre-bloc">{{ 'Comment ces chiffres sont calculés' | t }}</h2>
            <ul>
              <li>{{ 'Une personne placée = un dossier de stage, d\\'emploi ou de mission ouvert à l\\'acceptation et non annulé.' | t }}</li>
              <li>{{ 'Les réponses automatiques envoyées par la plateforme ne comptent pas comme des réponses d\\'entreprise.' | t }}</li>
              <li>{{ 'Les pays de moins de 5 personnes sont regroupés ; la part des femmes s\\'affiche à partir de 20 personnes.' | t }}</li>
              <li>{{ 'Mis à jour le {d}.' | t: { d: date(i.genere_le) } }}</li>
            </ul>
            <a class="btn btn-primary" routerLink="/InscriptionEtudiant">{{ 'Créer mon compte candidat' | t }}</a>
          </section>
        } @else if (indisponible()) {
          <div class="gs-carte gs-vide"><i class="ri-bar-chart-2-line" aria-hidden="true"></i><p>{{ 'Le rapport d\\'impact n\\'est pas encore publié.' | t }}</p>
            <a class="btn btn-primary" routerLink="/">{{ 'Retour à l\\'accueil' | t }}</a></div>
        } @else {
          <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
        }
      </main>
    </div>
  `,
  styles: `
    .une { margin: 1.4rem 0 1.6rem; }
    .chiffre-une { font-family: var(--nj-police-titre); font-size: clamp(3.2rem, 9vw, 5.5rem); font-weight: 800; line-height: 1; margin: 0; color: var(--nj-marque); }
    .libelle-une { font-family: var(--nj-police-titre); font-size: clamp(1.1rem, 2.4vw, 1.45rem); font-weight: 600; max-width: 34ch; margin: .4rem 0 0; }
    .detail-une { color: var(--nj-encre-douce); margin: .3rem 0 0; }
    .tuiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: .7rem; margin-bottom: 1rem; }
    .tuile { padding: .9rem 1rem; display: flex; flex-direction: column; gap: .15rem; color: var(--nj-encre-douce); font-size: .92rem; }
    .chiffre { font-family: var(--nj-police-titre); font-size: 1.75rem; font-weight: 700; color: var(--nj-encre); line-height: 1.1; margin: 0; }
    .titre-bloc { font-family: var(--nj-police-titre); font-size: 1.15rem; font-weight: 700; margin: 0 0 .9rem; }
    .respect { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 1rem; }
    .aide { color: var(--nj-encre-douce); font-size: .92rem; }
    .courbe { display: flex; align-items: flex-end; gap: 4px; height: 190px; padding-top: 1.2rem; }
    .colonne { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; min-width: 0; }
    .barre { width: 100%; max-width: 38px; min-height: 2px; background: var(--nj-marque); border-radius: 4px 4px 0 0; }
    .valeur { font-size: .75rem; color: var(--nj-encre-douce); margin-bottom: 2px; }
    .etiquette { font-size: .72rem; color: var(--nj-encre-douce); margin-top: 4px; white-space: nowrap; }
    details summary { cursor: pointer; color: var(--nj-lien); font-weight: 600; font-size: .92rem; }
    .barres { list-style: none; padding: 0; margin: 0; display: grid; gap: .55rem; }
    .barres li { display: grid; grid-template-columns: minmax(90px, 160px) 1fr 3rem; align-items: center; gap: .6rem; }
    .piste { height: 12px; background: var(--nj-surface-douce); border-radius: 6px; overflow: hidden; }
    .plein { display: block; height: 100%; background: var(--nj-marque); border-radius: 6px; }
    .total { text-align: right; font-weight: 700; }
    .methode { margin-top: 1.6rem; }
    .methode ul { color: var(--nj-encre-douce); font-size: .92rem; padding-left: 1.1rem; margin-bottom: 1rem; }
    @media (max-width: 575px) { .etiquette { font-size: .62rem; } .valeur { font-size: .66rem; } }
  `,
})
export class ImpactPage implements OnInit {
  private service = inject(ImpactService);
  private parametres = inject(ParametresService);
  private seo = inject(Seo);
  private readonly locale = inject(LOCALE_ID);

  readonly impact = signal<ImpactPublic | null>(null);
  readonly indisponible = signal(false);
  private readonly maxMois = computed(() => Math.max(1, ...(this.impact()?.evolution.map((m) => m.placements) ?? [1])));
  private readonly maxPays = computed(() => Math.max(1, ...(this.impact()?.par_pays.map((p) => p.total) ?? [1])));

  ngOnInit(): void {
    this.seo.definir({
      titre: 'Notre impact',
      description: 'Combien de personnes ont trouvé un stage, un emploi ou une mission, et comment les entreprises répondent aux candidats.',
      chemin: '/impact',
    }, this.parametres.p().nom_plateforme);
    this.service.impact().subscribe({
      next: (i) => this.impact.set(i),
      error: () => { this.indisponible.set(true); this.seo.introuvable(); },
    });
  }

  hauteur(n: number): number {
    return Math.round((n / this.maxMois()) * 100);
  }

  part(n: number): number {
    return Math.max(2, Math.round((n / this.maxPays()) * 100));
  }

  nombre(n: number): string {
    return formatNumber(n, this.locale, '1.0-0');
  }

  date(d: string): string {
    return formatDate(d, 'd MMMM y', this.locale);
  }

  mois(m: string): string {
    return formatDate(`${m}-01`, 'MMMM y', this.locale);
  }

  moisCourt(m: string): string {
    return formatDate(`${m}-01`, 'MMM', this.locale);
  }
}
