import { Component, DestroyRef, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { CabinetService, LIBELLES_CONTRATS, PageClient, PresentationClient } from '../../services/cabinet/cabinet-service';

/**
 * Lot C3 « Cabinets » : le client du cabinet ouvre le lien reçu (30 jours, sans compte).
 * Il voit les personnes qui ont donné leur accord (parcours, CV, note du cabinet), sans leurs contacts,
 * et dit qui il veut rencontrer.
 */
@Component({
  selector: 'app-mandat-client',
  imports: [TPipe, FormsModule],
  template: `
    <main class="page" id="contenu">
      <div class="conteneur">
        @if (chargement()) {
          <div class="text-center py-5"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
        } @else if (invalide()) {
          <div class="gs-carte p-4 text-center">
            <h1 class="h4">{{ 'Lien plus valable' | t }}</h1>
            <p class="mb-0">{{ 'Ce lien a expiré ou a été désactivé. Demandez un nouveau lien au cabinet.' | t }}</p>
          </div>
        } @else if (infos(); as i) {
          <header class="entete">
            <p class="de">{{ 'Proposé par {c}' | t: { c: i.cabinet } }}</p>
            <h1 class="titre">{{ i.mandat.poste }}</h1>
            <p class="meta">
              {{ i.mandat.reference }}@if (i.client) { · {{ i.client }} }
              · {{ (i.mandat.nombre_postes > 1 ? '{n} personnes à recruter' : '{n} personne à recruter') | t: { n: i.mandat.nombre_postes } }}
              @if (i.mandat.type_contrat) { · {{ contrats[i.mandat.type_contrat] | t }} }
              @if (i.mandat.lieu) { · {{ i.mandat.lieu }} }
            </p>
            <p class="aide">{{ 'Ces personnes ont accepté que leur profil vous soit montré. Pour les rencontrer, le cabinet organise le contact.' | t }}</p>
          </header>

          @if (i.presentations.length) {
            <ul class="liste">
              @for (p of i.presentations; track p.id) {
                <li class="gs-carte p-3 p-md-4" data-test="personne-client">
                  <div class="ligne">
                    <h2 class="nom">{{ p.candidat }}</h2>
                    @if (p.statut === 'retenu') { <span class="badge-statut badge-acceptee">{{ 'À rencontrer' | t }}</span> }
                    @if (p.statut === 'ecarte') { <span class="badge-statut badge-refusee">{{ 'Écartée' | t }}</span> }
                  </div>
                  @if (p.niveau_etude) { <p class="petit mb-1">{{ 'Niveau d\\'études' | t }} : {{ p.niveau_etude }}</p> }
                  @if (p.competences.length) {
                    <ul class="competences" [attr.aria-label]="'Compétences' | t">
                      @for (c of p.competences; track $index) { <li>{{ c }}</li> }
                    </ul>
                  }
                  @if (p.note_cabinet) { <p class="note"><strong>{{ 'Note du cabinet' | t }} :</strong> {{ p.note_cabinet }}</p> }
                  @if (p.a_cv) {
                    <a class="btn btn-light border btn-sm mb-2" [href]="urlCv(p)" target="_blank" rel="noopener noreferrer" data-test="cv-client">
                      <i class="ri-file-pdf-2-line me-1" aria-hidden="true"></i>{{ 'Voir le CV' | t }}</a>
                  } @else if (p.anonyme) {
                    <p class="petit">{{ 'CV anonyme : le CV sera visible après l\\'entretien.' | t }}</p>
                  }

                  <div class="avis">
                    <label class="form-label" [for]="'avis-' + p.id">{{ 'Votre commentaire (facultatif)' | t }}</label>
                    <textarea class="form-control" rows="2" maxlength="2000" [id]="'avis-' + p.id" [name]="'avis-' + p.id"
                      [(ngModel)]="commentaires[p.id]" data-test="avis-texte"></textarea>
                    <div class="d-flex flex-wrap gap-2 mt-2">
                      <button type="button" class="btn btn-primary btn-sm" [disabled]="envoi() === p.id" (click)="decider(p, 'retenu')" data-test="rencontrer">
                        <i class="ri-calendar-check-line me-1" aria-hidden="true"></i>{{ 'Je veux la rencontrer' | t }}</button>
                      <button type="button" class="btn btn-light border btn-sm" [disabled]="envoi() === p.id" (click)="decider(p, 'ecarte')" data-test="ecarter">
                        {{ 'Ne pas retenir' | t }}</button>
                    </div>
                  </div>
                </li>
              }
            </ul>
          } @else {
            <div class="gs-carte gs-vide">
              <i class="ri-user-search-line" aria-hidden="true"></i>
              <p>{{ 'Le cabinet n\\'a encore présenté personne. Revenez plus tard avec le même lien.' | t }}</p>
            </div>
          }
          <p class="petit mt-3">{{ 'Lien valable jusqu\\'au {d}.' | t: { d: date(i.expire_le) } }}</p>
        }
      </div>
    </main>
  `,
  styles: `
    .page { min-height: 100vh; background: var(--nj-fond, #f6f7fb); padding: 2rem 1rem 3rem; }
    .conteneur { max-width: 52rem; margin: 0 auto; }
    .entete { margin-bottom: 1.5rem; }
    .de { font-weight: 600; color: var(--nj-encre-douce); margin-bottom: .25rem; }
    .titre { font-size: clamp(1.5rem, 4vw, 2rem); font-weight: 800; color: var(--nj-encre); margin-bottom: .35rem; }
    .meta { color: var(--nj-encre); margin-bottom: .5rem; }
    .aide, .petit { font-size: .9rem; color: var(--nj-encre-douce); }
    .liste { list-style: none; padding: 0; margin: 0; display: grid; gap: 1rem; }
    .ligne { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem .8rem; margin-bottom: .35rem; }
    .nom { font-size: 1.15rem; font-weight: 700; margin: 0; }
    .competences { list-style: none; padding: 0; margin: 0 0 .6rem; display: flex; flex-wrap: wrap; gap: .35rem; }
    .competences li { background: var(--nj-info-fond); color: var(--nj-info); border-radius: 999px; padding: .15rem .6rem; font-size: .82rem; }
    .note { font-size: .92rem; margin-bottom: .6rem; }
    .avis { border-top: 1px solid var(--nj-bordure); padding-top: .75rem; margin-top: .25rem; }
  `,
})
export class MandatClientPage implements OnInit {
  private route = inject(ActivatedRoute);
  private service = inject(CabinetService);
  private notifications = inject(NotificationService);
  private readonly locale = inject(LOCALE_ID);

  readonly contrats = LIBELLES_CONTRATS;
  readonly chargement = signal(true);
  readonly invalide = signal(false);
  readonly infos = signal<PageClient | null>(null);
  readonly envoi = signal<number | null>(null);
  commentaires: Record<number, string> = {};
  private jeton = '';

  constructor() {
    // Le lien est personnel : ni indexé ni transmis à d'autres sites
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    meta.updateTag({ name: 'referrer', content: 'no-referrer' });
    inject(DestroyRef).onDestroy(() => {
      meta.updateTag({ name: 'robots', content: 'index, follow' });
      meta.removeTag("name='referrer'");
    });
  }

  ngOnInit(): void {
    this.jeton = this.route.snapshot.paramMap.get('jeton') ?? '';
    this.service.pageClient(this.jeton).subscribe({
      next: (i) => {
        this.commentaires = Object.fromEntries(i.presentations.map((p) => [p.id, p.avis_client ?? '']));
        this.infos.set(i);
        this.chargement.set(false);
      },
      error: () => { this.invalide.set(true); this.chargement.set(false); },
    });
  }

  urlCv(p: PresentationClient): string {
    return this.service.urlCvClient(this.jeton, p.id);
  }

  decider(p: PresentationClient, decision: 'retenu' | 'ecarte'): void {
    this.envoi.set(p.id);
    this.service.avisClient(this.jeton, p.id, decision, (this.commentaires[p.id] ?? '').trim() || null).subscribe({
      next: (r) => {
        this.envoi.set(null);
        this.infos.update((i) => i && { ...i, presentations: i.presentations.map((x) => (x.id === p.id ? r.presentation : x)) });
        this.notifications.succes(r.message);
      },
      error: (e) => { this.envoi.set(null); this.notifications.erreur(messageErreurApi(e, 'Votre avis n\'a pas pu être enregistré.')); },
    });
  }

  date(iso: string): string {
    return formatDate(iso, 'd MMMM y', this.locale);
  }
}
