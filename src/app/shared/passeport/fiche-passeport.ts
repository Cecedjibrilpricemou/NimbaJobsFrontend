import { Component, inject, input, LOCALE_ID } from '@angular/core';
import { formatDate } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TPipe } from '../preferences/traduction';
import { infoTypeOffre } from '../type-offre';
import { ContenuPasseport } from '../../services/passeport/passeport-service';

/**
 * Lot 7.2 — fiche du passeport de compétences (page publique et aperçu du candidat).
 *  <app-fiche-passeport [contenu]="passeport" />
 */
@Component({
  selector: 'app-fiche-passeport',
  imports: [TPipe, RouterLink],
  template: `
    @let c = contenu();
    <article class="fiche">
      <header>
        <h1 class="nom">{{ c.nom }}</h1>
        @if (c.metier) {
          <p class="metier">{{ c.metier }}@if (c.annees_experience) { <span>, {{ (c.annees_experience > 1 ? '{n} ans d’expérience' : '{n} an d’expérience') | t: { n: c.annees_experience } }}</span> }</p>
        }
        @if (c.ville || c.disponibilite || c.telephone) {
          <ul class="infos">
            @if (c.ville) { <li><i class="ri-map-pin-line" aria-hidden="true"></i>{{ c.ville }}</li> }
            @if (c.disponibilite) { <li><i class="ri-calendar-check-line" aria-hidden="true"></i>{{ 'Disponibilité :' | t }} {{ c.disponibilite }}</li> }
            @if (c.telephone) { <li><i class="ri-phone-line" aria-hidden="true"></i><a [href]="lienTel(c.telephone)">{{ c.telephone }}</a></li> }
          </ul>
        }
        @if (c.presentation) { <p class="presentation">{{ c.presentation }}</p> }
      </header>

      @if (c.experiences?.length) {
        <section>
          <h2>{{ 'Expériences vérifiées' | t }}</h2>
          <ul class="experiences">
            @for (e of c.experiences; track $index) {
              <li>
                <p class="titre">{{ e.titre }}</p>
                <p class="meta">{{ e.structure }}@if (e.debut || e.fin) { <span>, {{ periode(e.debut, e.fin) }}</span> }<span>, {{ type(e.source, e.type) | t }}</span></p>
                <p class="preuves">
                  <span class="badge-verifie"><i class="ri-shield-check-fill" aria-hidden="true"></i>{{ 'Vérifié par NimbaJobs' | t }}</span>
                  @if (e.recommande) { <span class="recommande"><i class="ri-thumb-up-line" aria-hidden="true"></i>{{ 'Recommandé' | t }}</span> }
                  @if (e.code_attestation && liens()) { <a class="attestation" [routerLink]="['/verifier', e.code_attestation]">{{ 'Vérifier l’attestation' | t }}</a> }
                </p>
                @if (e.competences.length) {
                  <ul class="puces" [attr.aria-label]="'Compétences confirmées' | t">
                    @for (comp of e.competences; track comp) { <li>{{ comp }}</li> }
                  </ul>
                }
              </li>
            }
          </ul>
        </section>
      }

      @if (c.competences?.length) {
        <section>
          <h2>{{ 'Compétences déclarées' | t }}</h2>
          <ul class="puces neutres">@for (comp of c.competences; track comp) { <li>{{ comp }}</li> }</ul>
        </section>
      }

      @if (c.langues?.length) {
        <section>
          <h2>{{ 'Langues' | t }}</h2>
          <ul class="langues">
            @for (l of c.langues; track $index) { <li><strong>{{ l.langue }}</strong>@if (l.niveau) { <span>{{ l.niveau | t }}</span> }</li> }
          </ul>
        </section>
      }

      <footer>
        {{ 'Les expériences « Vérifié par NimbaJobs » ont été confirmées par l’entreprise ou la personne qui a employé cette personne.' | t }}
        @if (c.mis_a_jour_le) { {{ 'Mis à jour le {d}.' | t: { d: date(c.mis_a_jour_le) } }} }
      </footer>
    </article>
  `,
  styles: `
    :host { display: block; }
    .fiche { background: var(--nj-surface); border: 1px solid var(--nj-bordure); border-radius: 16px; padding: clamp(1.1rem, 4vw, 2rem); }
    header { border-bottom: 3px solid var(--nj-or); padding-bottom: 1rem; margin-bottom: 1.2rem; }
    .nom { font-family: var(--nj-police-titre); font-size: clamp(1.7rem, 5vw, 2.3rem); font-weight: 700; color: var(--nj-encre); margin: 0 0 .2rem; line-height: 1.1; }
    .metier { font-size: 1.1rem; color: var(--nj-encre); margin: 0 0 .5rem; }
    .metier span { color: var(--nj-encre-douce); }
    .infos { display: flex; flex-wrap: wrap; gap: .3rem 1.1rem; list-style: none; padding: 0; margin: 0 0 .6rem; color: var(--nj-encre-douce); font-size: .95rem; }
    .infos li { display: inline-flex; align-items: center; gap: .3rem; }
    .infos a { color: var(--nj-lien); font-weight: 600; }
    .presentation { margin: .4rem 0 0; color: var(--nj-encre); max-width: 60ch; }
    h2 { font-family: var(--nj-police-titre); font-size: 1.1rem; font-weight: 700; color: var(--nj-encre); margin: 0 0 .7rem; }
    section { margin-bottom: 1.4rem; }
    .experiences { list-style: none; padding: 0; margin: 0; display: grid; gap: 1rem; }
    .experiences > li { padding-left: .9rem; border-left: 3px solid var(--nj-succes); }
    .titre { font-weight: 700; color: var(--nj-encre); margin: 0; }
    .meta { color: var(--nj-encre-douce); font-size: .92rem; margin: .1rem 0 .35rem; }
    .preuves { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem .8rem; margin: 0 0 .4rem; font-size: .88rem; }
    .badge-verifie { display: inline-flex; align-items: center; gap: .3rem; font-weight: 600; padding: .15rem .55rem; border-radius: 999px;
      background: var(--nj-succes-fond); color: var(--nj-succes); }
    .recommande { display: inline-flex; align-items: center; gap: .3rem; color: var(--nj-encre); }
    .attestation { color: var(--nj-lien); font-weight: 600; }
    .puces { display: flex; flex-wrap: wrap; gap: .35rem; list-style: none; padding: 0; margin: 0; }
    .puces li { font-size: .86rem; padding: .2rem .6rem; border-radius: 999px; background: var(--nj-succes-fond); color: var(--nj-encre); }
    .puces.neutres li { background: var(--nj-surface-douce); border: 1px solid var(--nj-bordure); }
    .langues { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: .4rem 1.4rem; }
    .langues span { color: var(--nj-encre-douce); margin-left: .35rem; }
    footer { font-size: .84rem; color: var(--nj-encre-douce); border-top: 1px solid var(--nj-bordure); padding-top: .8rem; }
  `,
})
export class FichePasseport {
  readonly contenu = input.required<ContenuPasseport>();
  /** false dans l'aperçu (pas de navigation) */
  readonly liens = input(true);
  private readonly locale = inject(LOCALE_ID);

  type(source: string, type: string): string {
    return source === 'petit_boulot' ? 'Petit boulot' : type === 'mission' ? 'Mission' : infoTypeOffre(type).libelle;
  }

  periode(debut: string | null, fin: string | null): string {
    const d = debut ? formatDate(debut, 'MMM y', this.locale) : null;
    const f = fin ? formatDate(fin, 'MMM y', this.locale) : null;
    return d && f && d !== f ? `${d} – ${f}` : (f ?? d ?? '');
  }

  date(d: string): string {
    return formatDate(d, 'd MMMM y', this.locale);
  }

  lienTel(tel: string): string {
    return 'tel:' + tel.replace(/[^0-9+]/g, '');
  }
}
