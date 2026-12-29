import { Component, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { CvthequeService, MaCvtheque as Donnees, ReglageCvtheque } from '../../services/cvtheque/cvtheque-service';

/**
 * Lot 11.1 : le candidat choisit de figurer dans la CVthèque (désactivé par défaut),
 * voit ce que les entreprises voient, et qui l'a contacté.
 * Il peut aussi autoriser le téléchargement de son CV (désactivé par défaut) et voit qui l'a téléchargé.
 */
@Component({
  selector: 'app-ma-cvtheque',
  imports: [TPipe, RouterLink],
  template: `
    <h2 class="gs-titre-page">{{ 'CVthèque' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Laissez les entreprises vous trouver, même sans offre publiée. Elles vous écrivent par email ; vous répondez seulement si cela vous intéresse.' | t }}</p>

    @if (profilRequis()) {
      <div class="gs-carte gs-vide">
        <i class="ri-user-3-line" aria-hidden="true"></i>
        <p>{{ 'Complétez d\\'abord votre profil.' | t }}</p>
        <a class="btn btn-primary" routerLink="/dashboardetudiant/profil">{{ 'Compléter mon profil' | t }}</a>
      </div>
    } @else if (donnees(); as d) {
      <div class="gs-carte p-3 mb-3 reglage">
        <div class="form-check form-switch m-0">
          <input class="form-check-input" type="checkbox" role="switch" id="cvtheque-visible" [checked]="d.visible" [disabled]="envoi()"
            (change)="regler({ visible: $any($event.target).checked }, $any($event.target))">
          <label class="form-check-label fw-bold" for="cvtheque-visible">{{ 'Les entreprises abonnées peuvent trouver mon profil' | t }}</label>
        </div>
        <p class="aide mb-0" data-test="etat-cvtheque">
          @if (d.visible) { {{ 'Activé depuis le {d}. Vous pouvez l\\'arrêter quand vous voulez.' | t: { d: date(d.depuis!) } }} }
          @else { {{ 'Désactivé : aucune entreprise ne voit votre profil dans la CVthèque.' | t }} }
        </p>

        <div class="form-check form-switch m-0 mt-3">
          <input class="form-check-input" type="checkbox" role="switch" id="cvtheque-cv" [checked]="d.cv_telechargeable"
            [disabled]="envoi() || (!d.a_un_cv && !d.cv_telechargeable)"
            (change)="regler({ cv: $any($event.target).checked }, $any($event.target))">
          <label class="form-check-label fw-bold" for="cvtheque-cv">{{ 'Les entreprises abonnées peuvent télécharger mon CV' | t }}</label>
        </div>
        <p class="aide mb-0" data-test="etat-cv">
          @if (!d.a_un_cv) {
            {{ 'Enregistrez d\\'abord votre CV (PDF) dans votre profil.' | t }}
            <a class="lien-inline" routerLink="/dashboardetudiant/profil">{{ 'Ajouter mon CV' | t }}</a>
          } @else if (d.cv_telechargeable && d.visible) {
            {{ 'Activé : les entreprises abonnées téléchargent le CV de votre profil, avec les coordonnées qu\\'il contient.' | t }}
          } @else if (d.cv_telechargeable) {
            {{ 'Activé, mais votre profil n\\'est pas visible : personne ne peut télécharger votre CV pour l\\'instant.' | t }}
          } @else {
            {{ 'Désactivé : les entreprises voient votre fiche, jamais votre CV.' | t }}
          }
        </p>
        @if (erreur()) { <p class="text-danger small mt-2 mb-0" role="alert">{{ erreur()! | t }}</p> }
      </div>

      <div class="grille">
        <section class="gs-carte p-3" aria-labelledby="titre-apercu">
          <h3 id="titre-apercu" class="titre-bloc">{{ 'Ce que les entreprises voient' | t }}</h3>
          <p class="nom">{{ d.apercu.nom }}</p>
          <p class="metier">{{ d.apercu.metier || d.apercu.domaine || d.apercu.filiere || '—' }}</p>
          <p class="infos">
            @if (d.apercu.ville) { <span><i class="ri-map-pin-line" aria-hidden="true"></i>{{ d.apercu.ville }}</span> }
            @if (d.apercu.experiences_verifiees) { <span><i class="ri-shield-check-line" aria-hidden="true"></i>{{ 'Expériences vérifiées : {n}' | t: { n: d.apercu.experiences_verifiees } }}</span> }
          </p>
          @if (d.apercu.competences.length) { <ul class="competences">@for (c of d.apercu.competences; track c) { <li>{{ c }}</li> }</ul> }
          <p class="aide mt-2 mb-0"><i class="ri-eye-off-line" aria-hidden="true"></i>
            @if (d.cv_telechargeable && d.visible) {
              {{ 'Jamais montrés sur la fiche : votre nom complet, email, téléphone, adresse, âge et genre.' | t }}
            } @else {
              {{ 'Jamais montrés : votre nom complet, email, téléphone, adresse, âge, genre et votre CV.' | t }}
            }
          </p>
          <a class="lien" routerLink="/dashboardetudiant/profil">{{ 'Modifier mon profil' | t }}</a>
        </section>

        <section class="gs-carte p-3" aria-labelledby="titre-contacts">
          <h3 id="titre-contacts" class="titre-bloc">{{ 'Entreprises qui vous ont écrit' | t }}</h3>
          @if (d.contacts.length) {
            <ul class="contacts">
              @for (c of d.contacts; track c.id) {
                <li data-test="contact-recu">
                  <p class="mb-0"><span class="fw-bold">{{ c.entreprise?.nom ?? ('Entreprise' | t) }}</span> <span class="quand">{{ date(c.le) }}</span></p>
                  @if (c.offre) { <a class="lien" [routerLink]="['/dashboardetudiant/offres', c.offre.id]">{{ c.offre.titre }}</a> }
                  <p class="message">{{ c.message }}</p>
                </li>
              }
            </ul>
            <p class="aide mb-0">{{ 'La réponse se fait par email, à l\\'adresse indiquée dans le message reçu.' | t }}</p>
          } @else {
            <p class="aide mb-0">{{ 'Aucune entreprise ne vous a encore écrit.' | t }}</p>
          }
        </section>

        <section class="gs-carte p-3" aria-labelledby="titre-telechargements">
          <h3 id="titre-telechargements" class="titre-bloc">{{ 'Entreprises qui ont téléchargé votre CV' | t }}</h3>
          @if (d.telechargements?.length) {
            <ul class="contacts">
              @for (t of d.telechargements; track t.id) {
                <li data-test="telechargement-recu">
                  <p class="mb-0"><span class="fw-bold">{{ t.entreprise?.nom ?? ('Entreprise' | t) }}</span> <span class="quand">{{ date(t.le) }}</span></p>
                </li>
              }
            </ul>
          } @else {
            <p class="aide mb-0">{{ 'Aucune entreprise n\\'a encore téléchargé votre CV.' | t }}</p>
          }
        </section>
      </div>
    } @else {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
    }
  `,
  styles: `
    .reglage .form-check { display: flex; align-items: flex-start; gap: .7rem; padding-left: 0; }
    .reglage .form-check-input { flex-shrink: 0; width: 2.6rem; height: 1.35rem; margin: 0; float: none; cursor: pointer; }
    .reglage .form-check-label { cursor: pointer; }
    .aide { font-size: .88rem; color: var(--nj-encre-douce); margin-top: .4rem; }
    .aide i { margin-right: .3rem; }
    .grille { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: .8rem; align-items: start; }
    .titre-bloc { font-family: var(--nj-police-titre); font-size: 1.05rem; font-weight: 700; margin: 0 0 .7rem; }
    .nom { font-family: var(--nj-police-titre); font-weight: 700; font-size: 1.1rem; margin: 0; }
    .metier { margin: 0 0 .3rem; font-weight: 600; }
    .infos { display: flex; flex-wrap: wrap; gap: .1rem .9rem; margin: 0 0 .4rem; font-size: .87rem; color: var(--nj-encre-douce); }
    .infos i { margin-right: .25rem; }
    .competences { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: .3rem; }
    .competences li { font-size: .8rem; padding: .1rem .55rem; border-radius: 999px; background: var(--nj-surface-douce); border: 1px solid var(--nj-bordure); }
    .lien-inline { color: var(--nj-lien); font-weight: 600; margin-left: .3rem; }
    .lien { display: inline-block; margin-top: .5rem; color: var(--nj-lien); font-weight: 600; }
    .contacts { list-style: none; padding: 0; margin: 0 0 .6rem; display: grid; gap: .7rem; }
    .contacts li { border-bottom: 1px solid var(--nj-bordure); padding-bottom: .6rem; }
    .contacts .lien { margin-top: .1rem; font-size: .9rem; }
    .quand { color: var(--nj-encre-douce); font-size: .85rem; margin-left: .4rem; }
    .message { margin: .3rem 0 0; font-size: .92rem; white-space: pre-line; overflow-wrap: anywhere; }
  `,
})
export class MaCvtheque implements OnInit {
  private service = inject(CvthequeService);
  private notifications = inject(NotificationService);
  private readonly locale = inject(LOCALE_ID);

  readonly donnees = signal<Donnees | null>(null);
  readonly profilRequis = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal<string | null>(null);

  ngOnInit(): void {
    this.service.moi().subscribe({
      next: (d) => this.donnees.set(d),
      error: (e) => {
        if (e?.error?.profil_requis) { this.profilRequis.set(true); return; }
        this.notifications.erreur(messageErreurApi(e, 'Impossible de charger la CVthèque.'));
      },
    });
  }

  regler(reglage: ReglageCvtheque, champ: HTMLInputElement): void {
    this.envoi.set(true);
    this.erreur.set(null);
    this.service.regler(reglage).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.notifications.succes(r.message);
        this.donnees.update((d) => d && ({
          ...d, visible: r.visible, cv_telechargeable: r.cv_telechargeable,
          depuis: r.visible ? (d.depuis ?? new Date().toISOString()) : null,
        }));
      },
      error: (e) => { this.envoi.set(false); champ.checked = !champ.checked; this.erreur.set(messageErreurApi(e, 'Le réglage n\'a pas pu être enregistré.')); },
    });
  }

  date(d: string): string {
    return formatDate(d, 'd MMM y', this.locale);
  }
}
