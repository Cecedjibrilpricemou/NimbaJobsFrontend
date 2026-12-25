import { Component, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { EntetePublique } from '../../shared/entete-publique/entete-publique';
import { PlusService, SuiviParrainage } from '../../services/plus/plus-service';

/**
 * Lot 11.2 : lien de suivi remis à une organisation qui offre Plus à des jeunes.
 * Des chiffres seulement : aucun nom, résultats masqués sous 3 personnes.
 */
@Component({
  selector: 'app-parrainage',
  imports: [TPipe, EntetePublique],
  template: `
    <div class="page-publique">
      <app-entete-publique />
      <main class="container py-4 py-md-5" style="max-width: 760px">
        @if (suivi(); as s) {
          <h1 class="gs-titre-page">{{ s.organisation }}</h1>
          <p class="gs-sous-titre">{{ 'Suivi de votre parrainage : {m} mois de Plus offerts à chaque jeune qui utilise votre code.' | t: { m: s.mois } }}</p>

          <div class="tuiles" data-test="suivi-places">
            <div class="gs-carte tuile"><span class="chiffre">{{ s.utilisees }} / {{ s.places }}</span><span>{{ 'places utilisées' | t }}</span></div>
            <div class="gs-carte tuile"><span class="chiffre">{{ s.actives }}</span><span>{{ 'jeunes ont Plus en ce moment' | t }}</span></div>
          </div>
          <p class="etat">
            @if (s.ouvert) {
              {{ s.expire_le ? ('Le code reste utilisable jusqu\\'au {d}.' | t: { d: date(s.expire_le) }) : ('Le code reste utilisable.' | t) }}
            } @else { {{ 'Le code n\\'est plus utilisable.' | t }} }
          </p>

          <section class="gs-carte p-3 p-md-4" aria-labelledby="titre-resultats">
            <h2 id="titre-resultats" class="titre-bloc">{{ 'Leurs candidatures depuis le début' | t }}</h2>
            @if (s.resultats; as r) {
              <dl class="resultats" data-test="suivi-resultats">
                <div><dt>{{ 'Candidatures envoyées' | t }}</dt><dd>{{ r.candidatures }}</dd></div>
                <div><dt>{{ 'Ouvertes par un recruteur' | t }}</dt><dd>{{ r.ouvertes }}</dd></div>
                <div><dt>{{ 'Entretiens' | t }}</dt><dd>{{ r.entretiens }}</dd></div>
                <div><dt>{{ 'Acceptées' | t }}</dt><dd>{{ r.acceptees }}</dd></div>
              </dl>
            } @else {
              <p class="mb-0 aide" data-test="suivi-masque">{{ 'Les résultats s\\'affichent à partir de {n} jeunes, pour que personne ne soit reconnaissable.' | t: { n: s.seuil } }}</p>
            }
          </section>
          <p class="aide mt-3">{{ 'Aucun nom ni aucune coordonnée n\\'est montré ici. Gardez ce lien pour vous : il est propre à votre organisation.' | t }}</p>
        } @else if (introuvable()) {
          <div class="gs-carte gs-vide"><i class="ri-link-unlink" aria-hidden="true"></i><p>{{ 'Ce lien de suivi n\\'existe pas.' | t }}</p></div>
        } @else {
          <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
        }
      </main>
    </div>
  `,
  styles: `
    .tuiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: .7rem; margin-bottom: .6rem; }
    .tuile { padding: 1rem; display: flex; flex-direction: column; gap: .2rem; color: var(--nj-encre-douce); }
    .chiffre { font-family: var(--nj-police-titre); font-size: 2rem; font-weight: 700; color: var(--nj-encre); line-height: 1.1; }
    .etat { color: var(--nj-encre-douce); margin-bottom: 1rem; }
    .titre-bloc { font-family: var(--nj-police-titre); font-size: 1.1rem; font-weight: 700; margin: 0 0 .8rem; }
    .resultats { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: .8rem; margin: 0; }
    .resultats dt { font-weight: 400; color: var(--nj-encre-douce); font-size: .9rem; }
    .resultats dd { font-family: var(--nj-police-titre); font-size: 1.5rem; font-weight: 700; margin: 0; }
    .aide { color: var(--nj-encre-douce); font-size: .9rem; }
  `,
})
export class ParrainagePage implements OnInit {
  private service = inject(PlusService);
  private route = inject(ActivatedRoute);
  private meta = inject(Meta);
  private readonly locale = inject(LOCALE_ID);

  readonly suivi = signal<SuiviParrainage | null>(null);
  readonly introuvable = signal(false);

  ngOnInit(): void {
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    const jeton = this.route.snapshot.paramMap.get('jeton') ?? '';
    if (!/^[A-Za-z0-9]{40}$/.test(jeton)) { this.introuvable.set(true); return; }
    this.service.suivi(jeton).subscribe({
      next: (s) => this.suivi.set(s),
      error: () => this.introuvable.set(true),
    });
  }

  date(d: string): string {
    return formatDate(d, 'd MMMM y', this.locale);
  }
}
