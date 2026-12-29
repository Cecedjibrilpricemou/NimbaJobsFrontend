import { Component, computed, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { CvthequeService, FiltresCvtheque, ProfilCvtheque, ResultatCvtheque } from '../../services/cvtheque/cvtheque-service';
import { enregistrerFichier } from '../../services/candidature/candidature-service';

const TYPES: Record<string, string> = { etudiant: 'Étudiant', diplome: 'Jeune diplômé', professionnel: 'Professionnel' };

/**
 * Lot 11.1 : CVthèque côté entreprise. Seules les personnes qui l'ont choisi y figurent.
 * Avec un pass : recherche et contact par email (quota sur 30 jours).
 * CV autorisés par la personne : téléchargement un par un, ou en ZIP pour une recherche par mot-clé.
 */
@Component({
  selector: 'app-cvtheque',
  imports: [TPipe, FormsModule, RouterLink],
  template: `
    <h2 class="gs-titre-page">{{ 'CVthèque' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Des personnes qui ont choisi d\\'être trouvées par les entreprises. Vous voyez leur profil, jamais leurs coordonnées : vous leur écrivez, elles répondent si elles le souhaitent.' | t }} {{ 'Certaines acceptent aussi que vous téléchargiez leur CV.' | t }}</p>

    @if (resultat(); as r) {
      @if (r.pass_requis) {
        <div class="gs-carte p-4 pass" data-test="cvtheque-pass">
          <i class="ri-vip-crown-line" aria-hidden="true"></i>
          <div>
            <p class="fw-bold mb-1">{{ '{n} profils disponibles dans la CVthèque' | t: { n: r.total } }}</p>
            <p class="mb-2">{{ 'La recherche et le contact sont compris dans le Pass Pro (30 contacts par mois) et le Pass Entreprise (100).' | t }}</p>
            @if (auth.peut('abonnement')) { <a class="btn btn-primary" routerLink="/entreprisedashboard/abonnement">{{ 'Voir les formules' | t }}</a> }
          </div>
        </div>
      } @else {
        <form class="gs-carte p-3 mb-3 filtres" (ngSubmit)="chercher(1)" role="search">
          <div class="champ large">
            <label class="form-label" for="cv-q">{{ 'Métier, domaine ou compétence' | t }}</label>
            <input id="cv-q" class="form-control" name="q" [(ngModel)]="q" maxlength="80" [placeholder]="'Ex. : comptable, Excel, électricien' | t">
          </div>
          <div class="champ">
            <label class="form-label" for="cv-ville">{{ 'Ville' | t }}</label>
            <input id="cv-ville" class="form-control" name="ville" [(ngModel)]="ville" maxlength="80">
          </div>
          <div class="champ">
            <label class="form-label" for="cv-type">{{ 'Profil' | t }}</label>
            <select id="cv-type" class="form-select" name="type" [(ngModel)]="type">
              <option value="">{{ 'Tous' | t }}</option>
              @for (t of types; track t.valeur) { <option [value]="t.valeur">{{ t.libelle | t }}</option> }
            </select>
          </div>
          <div class="form-check verifie">
            <input id="cv-verifie" type="checkbox" class="form-check-input" name="verifie" [(ngModel)]="verifie">
            <label class="form-check-label" for="cv-verifie">{{ 'Avec une expérience vérifiée' | t }}</label>
          </div>
          <div class="form-check verifie">
            <input id="cv-telechargeable" type="checkbox" class="form-check-input" name="cv" [(ngModel)]="avecCv">
            <label class="form-check-label" for="cv-telechargeable">{{ 'Avec un CV téléchargeable' | t }}</label>
          </div>
          <button type="submit" class="btn btn-primary" [disabled]="chargement()">{{ 'Rechercher' | t }}</button>
        </form>

        <p class="resume" data-test="cvtheque-resume">
          <span>{{ (r.total === 1 ? '1 profil' : '{n} profils') | t: { n: r.total } }}</span>
          <span>{{ 'Contacts utilisés sur 30 jours : {u} sur {q}' | t: { u: r.contacts_utilises ?? 0, q: r.quota ?? 0 } }}</span>
        </p>

        @if (motCle() && (r.cv_disponibles ?? 0) > 0) {
          <div class="gs-carte p-3 mb-3 lot-cv" data-test="lot-cv">
            <div class="min-w-0">
              <p class="fw-bold mb-1">{{ ((r.cv_disponibles ?? 0) > 1 ? '{n} CV téléchargeables pour « {q} »' : '1 CV téléchargeable pour « {q} »') | t: { n: r.cv_disponibles ?? 0, q: motCle() } }}</p>
              <p class="aide mb-0">{{ 'Décochez les fiches à laisser de côté. Jusqu\\'à {z} CV par fichier ZIP et {p} par jour : {u} téléchargés aujourd\\'hui.' | t: { z: r.cv_par_zip ?? 0, p: r.plafond_jour ?? 0, u: r.telechargements_jour ?? 0 } }}</p>
            </div>
            <div class="actions-lot">
              @if (cvDeLaPage(r).length) {
                <button type="button" class="btn btn-light border btn-sm" (click)="cocherPage(r, toutCoche(r) ? false : true)" data-test="cocher-page">
                  {{ (toutCoche(r) ? 'Tout décocher sur cette page' : 'Tout cocher sur cette page') | t }}</button>
              }
              <button type="button" class="btn btn-primary" (click)="telechargerZip()" data-test="telecharger-zip"
                [disabled]="telechargement() !== null || nombreZip(r) === 0">
                @if (telechargement() === 'zip') { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> }
                @else { <i class="ri-file-zip-line" aria-hidden="true"></i> }
                {{ 'Télécharger les CV de cette recherche ({n})' | t: { n: nombreZip(r) } }}</button>
            </div>
          </div>
        } @else if (!motCle() && aDesCv(r)) {
          <p class="aide astuce"><i class="ri-lightbulb-line" aria-hidden="true"></i>{{ 'Cherchez un métier ou une compétence pour télécharger plusieurs CV d\\'un coup.' | t }}</p>
        }

        @if (r.profils.length) {
          <ul class="profils">
            @for (p of r.profils; track p.id) {
              <li class="gs-carte" data-test="profil-cvtheque">
                <div class="entete">
                  <div class="min-w-0">
                    <p class="nom">{{ p.nom }}</p>
                    <p class="metier">{{ p.metier || p.domaine || p.filiere || (libelleType(p.type_profil) | t) }}</p>
                  </div>
                  @if (p.experiences_verifiees) {
                    <span class="verifie-badge"><i class="ri-shield-check-line" aria-hidden="true"></i>
                      {{ (p.experiences_verifiees > 1 ? '{n} expériences vérifiées' : '1 expérience vérifiée') | t: { n: p.experiences_verifiees } }}</span>
                  }
                </div>
                <p class="infos">
                  @if (p.type_profil) { <span>{{ libelleType(p.type_profil) | t }}</span> }
                  @if (p.ville) { <span><i class="ri-map-pin-line" aria-hidden="true"></i>{{ p.ville }}</span> }
                  @if (p.annees_experience) { <span><i class="ri-briefcase-line" aria-hidden="true"></i>{{ (p.annees_experience > 1 ? '{n} ans d\\'expérience' : '1 an d\\'expérience') | t: { n: p.annees_experience } }}</span> }
                  @if (p.disponibilite) { <span><i class="ri-calendar-line" aria-hidden="true"></i>{{ p.disponibilite | t }}</span> }
                </p>
                @if (p.presentation_courte) { <p class="presentation">{{ p.presentation_courte }}</p> }
                @if (p.competences.length) {
                  <ul class="competences">@for (c of p.competences; track c) { <li>{{ c }}</li> }</ul>
                }
                @if (p.cv_telechargeable) {
                  <div class="cv" data-test="cv-telechargeable">
                    @if (motCle()) {
                      <div class="form-check m-0">
                        <input class="form-check-input" type="checkbox" [id]="'zip-' + p.id" [checked]="!exclus().has(p.id)" (change)="basculer(p.id)">
                        <label class="form-check-label" [for]="'zip-' + p.id">{{ 'Dans le ZIP' | t }}</label>
                      </div>
                    }
                    <button type="button" class="btn btn-light border btn-sm" (click)="telechargerCv(p)" [disabled]="telechargement() !== null"
                      data-test="telecharger-cv">
                      @if (telechargement() === p.id) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> }
                      @else { <i class="ri-download-2-line" aria-hidden="true"></i> }
                      {{ 'Télécharger le CV' | t }}</button>
                  </div>
                }
                @if (p.deja_contacte_le) {
                  <p class="contacte"><i class="ri-mail-check-line" aria-hidden="true"></i>{{ 'Contacté le {d}' | t: { d: date(p.deja_contacte_le) } }}</p>
                } @else if (aContacter() === p.id) {
                  <form class="contact" (ngSubmit)="envoyer(p)" data-test="form-contact">
                    <label class="form-label" [for]="'msg-' + p.id">{{ 'Votre message' | t }}</label>
                    <textarea [id]="'msg-' + p.id" class="form-control" name="message" rows="4" maxlength="1000" [(ngModel)]="message"
                      [placeholder]="'Présentez votre entreprise et le poste. La personne vous répond par email.' | t"></textarea>
                    @if (r.offres?.length) {
                      <label class="form-label mt-2" [for]="'offre-' + p.id">{{ 'Offre concernée (facultatif)' | t }}</label>
                      <select [id]="'offre-' + p.id" class="form-select" name="offre" [(ngModel)]="offreId">
                        <option [ngValue]="null">{{ 'Aucune' | t }}</option>
                        @for (o of r.offres; track o.id) { <option [ngValue]="o.id">{{ o.titre }}</option> }
                      </select>
                    }
                    @if (erreur()) { <p class="text-danger small mt-2 mb-0" role="alert">{{ erreur()! | t }}</p> }
                    <div class="d-flex flex-wrap gap-2 mt-2">
                      <button type="submit" class="btn btn-primary btn-sm" [disabled]="envoi() || message.trim().length < 20">
                        @if (envoi()) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> }{{ 'Envoyer par email' | t }}</button>
                      <button type="button" class="btn btn-light border btn-sm" (click)="aContacter.set(null)">{{ 'Annuler' | t }}</button>
                    </div>
                  </form>
                } @else if (auth.peutAgir('decider')) {
                  <button type="button" class="btn btn-light border btn-sm align-self-start" (click)="ouvrir(p)"
                    [disabled]="(r.contacts_utilises ?? 0) >= (r.quota ?? 0)"><i class="ri-mail-send-line" aria-hidden="true"></i> {{ 'Contacter' | t }}</button>
                }
              </li>
            }
          </ul>
          @if ((r.pages ?? 1) > 1) {
            <nav class="pages" [attr.aria-label]="'Pages' | t">
              <button type="button" class="btn btn-light border btn-sm" [disabled]="(r.page ?? 1) <= 1" (click)="chercher((r.page ?? 1) - 1)">{{ 'Précédent' | t }}</button>
              <span>{{ 'Page {p} sur {n}' | t: { p: r.page ?? 1, n: r.pages ?? 1 } }}</span>
              <button type="button" class="btn btn-light border btn-sm" [disabled]="(r.page ?? 1) >= (r.pages ?? 1)" (click)="chercher((r.page ?? 1) + 1)">{{ 'Suivant' | t }}</button>
            </nav>
          }
        } @else {
          <div class="gs-carte gs-vide"><i class="ri-user-search-line" aria-hidden="true"></i><p class="mb-0">{{ 'Aucun profil ne correspond. Essayez un autre mot.' | t }}</p></div>
        }
      }
    } @else {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
    }
  `,
  styles: `
    .pass { display: flex; gap: .9rem; align-items: flex-start; }
    .pass > i { font-size: 1.6rem; color: var(--nj-or); }
    .filtres { display: flex; flex-wrap: wrap; gap: .7rem 1rem; align-items: flex-end; }
    .champ { flex: 1 1 160px; }
    .champ.large { flex: 2 1 260px; }
    .verifie { padding-bottom: .45rem; }
    .resume { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .3rem 1rem; color: var(--nj-encre-douce); font-size: .9rem; }
    .profils { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: .8rem; }
    .profils > li { display: flex; flex-direction: column; gap: .45rem; padding: 1rem; }
    .entete { display: flex; justify-content: space-between; gap: .6rem; align-items: flex-start; }
    .nom { font-family: var(--nj-police-titre); font-weight: 700; font-size: 1.1rem; margin: 0; }
    .metier { margin: 0; color: var(--nj-encre); font-weight: 600; overflow-wrap: anywhere; }
    .verifie-badge { display: inline-flex; align-items: center; gap: .25rem; font-size: .78rem; font-weight: 700; padding: .15rem .55rem; border-radius: 999px;
                     background: var(--nj-succes-fond); color: var(--nj-succes); white-space: nowrap; }
    .infos { display: flex; flex-wrap: wrap; gap: .1rem .9rem; margin: 0; font-size: .87rem; color: var(--nj-encre-douce); }
    .infos i { margin-right: .25rem; }
    .presentation { margin: 0; font-size: .92rem; overflow-wrap: anywhere; }
    .competences { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: .3rem; }
    .competences li { font-size: .8rem; padding: .1rem .55rem; border-radius: 999px; background: var(--nj-surface-douce); border: 1px solid var(--nj-bordure); }
    .contacte { margin: 0; font-size: .87rem; color: var(--nj-succes); font-weight: 600; }
    .contacte i { margin-right: .3rem; }
    .contact { border-top: 1px solid var(--nj-bordure); padding-top: .6rem; }
    .contact .btn { white-space: nowrap; }
    .lot-cv { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .8rem 1.2rem;
              border-left: 4px solid var(--nj-or); }
    .actions-lot { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }
    .actions-lot .btn i { margin-right: .3rem; }
    .aide { font-size: .88rem; color: var(--nj-encre-douce); }
    .astuce i { margin-right: .35rem; color: var(--nj-or); }
    .cv { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .5rem; border-top: 1px solid var(--nj-bordure); padding-top: .55rem; }
    .cv .btn i { margin-right: .25rem; }
    .pages { display: flex; justify-content: center; align-items: center; gap: .8rem; margin-top: 1rem; }
    .min-w-0 { min-width: 0; }
  `,
})
export class Cvtheque implements OnInit {
  private service = inject(CvthequeService);
  private notifications = inject(NotificationService);
  private readonly locale = inject(LOCALE_ID);
  readonly auth = inject(AuthService);

  readonly types = Object.entries(TYPES).map(([valeur, libelle]) => ({ valeur, libelle }));
  readonly resultat = signal<ResultatCvtheque | null>(null);
  readonly chargement = signal(false);
  readonly aContacter = signal<number | null>(null);
  readonly envoi = signal(false);
  readonly erreur = signal<string | null>(null);
  /** Filtres de la recherche affichée (et non ceux en cours de saisie) */
  readonly filtresActifs = signal<FiltresCvtheque>({});
  readonly motCle = computed(() => (this.filtresActifs().q ?? '').trim());
  /** Fiches décochées : laissées hors du ZIP */
  readonly exclus = signal<ReadonlySet<number>>(new Set());
  readonly telechargement = signal<number | 'zip' | null>(null);

  q = '';
  ville = '';
  type = '';
  verifie = false;
  avecCv = false;
  message = '';
  offreId: number | null = null;

  ngOnInit(): void {
    this.chercher(1);
  }

  chercher(page: number): void {
    this.chargement.set(true);
    // Changer de page garde la recherche affichée ; une nouvelle recherche repart de zéro
    const filtres: FiltresCvtheque = page === 1
      ? { q: this.q.trim(), ville: this.ville.trim(), type_profil: this.type, verifie: this.verifie, cv: this.avecCv }
      : this.filtresActifs();
    this.service.chercher({ ...filtres, page }).subscribe({
      next: (r) => {
        this.resultat.set(r);
        this.chargement.set(false);
        if (page === 1) { this.filtresActifs.set(filtres); this.exclus.set(new Set()); }
      },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'Impossible de charger la CVthèque.')); },
    });
  }

  ouvrir(p: ProfilCvtheque): void {
    this.aContacter.set(p.id);
    this.message = '';
    this.offreId = null;
    this.erreur.set(null);
  }

  envoyer(p: ProfilCvtheque): void {
    if (this.envoi()) return;
    this.envoi.set(true);
    this.erreur.set(null);
    this.service.contacter(p.id, this.message.trim(), this.offreId).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.aContacter.set(null);
        this.notifications.succes(r.message);
        this.resultat.update((res) => res && ({
          ...res, contacts_utilises: r.contacts_utilises,
          profils: res.profils.map((x) => (x.id === p.id ? { ...x, deja_contacte_le: r.deja_contacte_le } : x)),
        }));
      },
      error: (e) => { this.envoi.set(false); this.erreur.set(messageErreurApi(e, 'Le message n\'a pas pu être envoyé.')); },
    });
  }

  /* ----- Téléchargement des CV ----- */

  cvDeLaPage(r: ResultatCvtheque): ProfilCvtheque[] {
    return r.profils.filter((p) => p.cv_telechargeable);
  }

  aDesCv(r: ResultatCvtheque): boolean {
    return r.profils.some((p) => p.cv_telechargeable);
  }

  toutCoche(r: ResultatCvtheque): boolean {
    return this.cvDeLaPage(r).every((p) => !this.exclus().has(p.id));
  }

  basculer(id: number): void {
    this.exclus.update((s) => {
      const copie = new Set(s);
      if (copie.has(id)) copie.delete(id); else copie.add(id);
      return copie;
    });
  }

  cocherPage(r: ResultatCvtheque, cocher: boolean): void {
    this.exclus.update((s) => {
      const copie = new Set(s);
      for (const p of this.cvDeLaPage(r)) { if (cocher) copie.delete(p.id); else copie.add(p.id); }
      return copie;
    });
  }

  /** CV qui iront dans le ZIP : ceux de la recherche, moins les décochés, sous les plafonds */
  nombreZip(r: ResultatCvtheque): number {
    const restantJour = Math.max(0, (r.plafond_jour ?? 0) - (r.telechargements_jour ?? 0));
    return Math.max(0, Math.min((r.cv_disponibles ?? 0) - this.exclus().size, r.cv_par_zip ?? 0, restantJour));
  }

  telechargerCv(p: ProfilCvtheque): void {
    if (this.telechargement() !== null) return;
    this.telechargement.set(p.id);
    this.service.telechargerCv(p.id).subscribe({
      next: (rep) => {
        this.telechargement.set(null);
        if (rep.body) enregistrerFichier(rep.body, this.nomFichier(rep.headers.get('Content-Disposition'), `CV - ${p.nom}.pdf`));
        this.compterTelechargements(1);
      },
      error: (e) => this.erreurTelechargement(e, 'Le CV n\'a pas pu être téléchargé.'),
    });
  }

  telechargerZip(): void {
    if (this.telechargement() !== null) return;
    this.telechargement.set('zip');
    this.service.telechargerZip(this.filtresActifs(), [...this.exclus()]).subscribe({
      next: (rep) => {
        this.telechargement.set(null);
        if (rep.body) enregistrerFichier(rep.body, this.nomFichier(rep.headers.get('Content-Disposition'), 'CV.zip'));
        const n = Number(rep.headers.get('X-Nombre-Cv') ?? 0);
        this.compterTelechargements(n);
        this.notifications.succes(n > 1 ? `${n} CV téléchargés.` : '1 CV téléchargé.');
      },
      error: (e) => this.erreurTelechargement(e, 'Les CV n\'ont pas pu être téléchargés.'),
    });
  }

  private compterTelechargements(n: number): void {
    this.resultat.update((res) => res && ({ ...res, telechargements_jour: (res.telechargements_jour ?? 0) + n }));
  }

  /** Nom donné par le serveur (forme UTF-8 en priorité) */
  private nomFichier(entete: string | null, parDefaut: string): string {
    const utf8 = /filename\*=utf-8''([^;]+)/i.exec(entete ?? '')?.[1];
    if (utf8) { try { return decodeURIComponent(utf8); } catch { /* nom simple ci-dessous */ } }
    return /filename="?([^";]+)"?/.exec(entete ?? '')?.[1] ?? parDefaut;
  }

  /** Erreur reçue comme fichier : on lit le message JSON */
  private async erreurTelechargement(e: any, parDefaut: string): Promise<void> {
    this.telechargement.set(null);
    let corps = e?.error;
    if (corps instanceof Blob) {
      try { corps = JSON.parse(await corps.text()); } catch { corps = null; }
    }
    this.notifications.erreur(messageErreurApi({ ...e, error: corps }, parDefaut));
  }

  libelleType(t: string | null): string {
    return t ? TYPES[t] ?? t : '';
  }

  date(d: string): string {
    return formatDate(d, 'd MMM y', this.locale);
  }
}
