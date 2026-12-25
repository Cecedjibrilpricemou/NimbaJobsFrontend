import { Component, inject, input, LOCALE_ID, output } from '@angular/core';
import { formatDate } from '@angular/common';
import { TPipe } from '../preferences/traduction';
import { infoTypeOffre } from '../type-offre';
import { ExperienceVerifiee } from '../../services/experiences/experiences-service';
import { CompetencesConfirmees } from './competences-confirmees';

/**
 * Lot 7.1 — expériences vérifiées.
 *  Recruteur : <app-experiences-verifiees [experiences]="user.experiences_verifiees" />
 *  Candidat  : <app-experiences-verifiees [experiences]="liste" [gestion]="true" (basculer)="masquer($event)" />
 * Le candidat peut seulement masquer ou afficher une expérience.
 */
@Component({
  selector: 'app-experiences-verifiees',
  imports: [TPipe, CompetencesConfirmees],
  template: `
    <ul class="experiences">
      @for (e of experiences(); track e.id) {
        <li [class.masquee]="e.masquee">
          <div class="entete">
            <div>
              <p class="titre">{{ e.titre }}</p>
              <p class="meta">{{ e.structure }}
                @if (e.debut || e.fin) { <span>{{ periode(e) }}</span> }
                <span>{{ type(e) | t }}</span></p>
            </div>
            <span class="badge-verifie"><i class="ri-shield-check-fill" aria-hidden="true"></i>{{ 'Vérifié par NimbaJobs' | t }}</span>
          </div>
          @if (e.recommande) {
            <p class="recommande"><i class="ri-thumb-up-line" aria-hidden="true"></i>{{ (e.source === 'petit_boulot' ? 'Recommandé par la personne qui a publié la mission' : 'Recommandé par l’entreprise') | t }}</p>
          }
          <app-competences-confirmees [competences]="e.competences ?? []" />
          @if (gestion()) {
            <div class="actions">
              @if (e.masquee) { <span class="etat"><i class="ri-eye-off-line" aria-hidden="true"></i>{{ 'Masquée : les recruteurs ne la voient pas' | t }}</span> }
              <button type="button" class="btn btn-outline-secondary btn-sm" [disabled]="enCours() === e.id" (click)="basculer.emit(e)">
                @if (enCours() === e.id) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> }
                @else { <i [class]="e.masquee ? 'ri-eye-line me-1' : 'ri-eye-off-line me-1'" aria-hidden="true"></i> }
                {{ (e.masquee ? 'Afficher aux recruteurs' : 'Masquer aux recruteurs') | t }}
              </button>
            </div>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; }
    .experiences { list-style: none; padding: 0; margin: 0; display: grid; gap: .75rem; }
    li { border: 1px solid var(--nj-bordure); border-radius: 12px; padding: .85rem 1rem; background: var(--nj-surface); }
    li.masquee { background: var(--nj-surface-douce); }
    li.masquee .titre, li.masquee .meta { color: var(--nj-encre-douce); }
    .entete { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .5rem; }
    .titre { font-family: var(--nj-police-titre); font-weight: 600; color: var(--nj-encre); margin: 0; }
    .meta { font-size: .88rem; color: var(--nj-encre-douce); margin: .1rem 0 0; }
    .meta span::before { content: ', '; }
    .badge-verifie { display: inline-flex; align-items: center; gap: .3rem; align-self: flex-start; font-size: .8rem; font-weight: 600;
      padding: .2rem .6rem; border-radius: 999px; background: var(--nj-succes-fond); color: var(--nj-succes); }
    .recommande { font-size: .88rem; color: var(--nj-encre); margin: .5rem 0 0; display: flex; gap: .35rem; align-items: center; }
    .recommande i { color: var(--nj-succes); }
    .actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: .5rem; margin-top: .7rem; }
    .etat { font-size: .85rem; color: var(--nj-encre-douce); display: inline-flex; gap: .3rem; align-items: center; margin-right: auto; }
  `,
})
export class ExperiencesVerifiees {
  readonly experiences = input<ExperienceVerifiee[]>([]);
  readonly gestion = input(false);
  readonly enCours = input<number | null>(null);
  readonly basculer = output<ExperienceVerifiee>();

  private readonly locale = inject(LOCALE_ID);

  type(e: ExperienceVerifiee): string {
    return e.source === 'petit_boulot' ? 'Petit boulot' : e.type === 'mission' ? 'Mission' : infoTypeOffre(e.type).libelle;
  }

  periode(e: ExperienceVerifiee): string {
    const debut = e.debut ? formatDate(e.debut, 'MMM y', this.locale) : null;
    const fin = e.fin ? formatDate(e.fin, 'MMM y', this.locale) : null;
    return debut && fin && debut !== fin ? `${debut} – ${fin}` : (fin ?? debut ?? '');
  }
}
