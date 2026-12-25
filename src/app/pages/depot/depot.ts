import { Component, DestroyRef, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthLayout } from '../../shared/auth-layout/auth-layout';
import { messageErreurApi } from '../../shared/statut-candidature';
import { ACCEPT_DOCUMENT, BureauService, InfosDepot, refusFichier, tailleLisible } from '../../services/bureau/bureau-service';

/**
 * Lot 8.2 — lien reçu par le client d'une entreprise (7 jours, sans compte) :
 * il dépose ses fichiers dans le dossier, sans voir les autres documents.
 */
@Component({
  selector: 'app-depot',
  imports: [TPipe, AuthLayout],
  template: `
    <app-auth-layout accroche="Envoyez vos documents à l'entreprise, sans créer de compte." theme="pro">
      @if (chargement()) {
        <div class="text-center py-5"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
      } @else if (invalide()) {
        <h2 class="auth-titre">{{ 'Lien plus valable' | t }}</h2>
        <div class="auth-alerte erreur" role="alert"><i class="ri-error-warning-line" aria-hidden="true"></i>
          <span>{{ 'Ce lien a expiré ou a été désactivé. Demandez un nouveau lien à l\\'entreprise.' | t }}</span></div>
      } @else if (infos(); as i) {
        <h2 class="auth-titre">{{ 'Documents pour {n}' | t: { n: i.entreprise } }}</h2>
        @if (i.client) { <p class="auth-sous-titre">{{ 'Dossier de {n}' | t: { n: i.client } }}</p> }
        <div class="auth-alerte info" role="status"><i class="ri-information-line" aria-hidden="true"></i>
          <span>{{ 'Lien valable jusqu\\'au {d}. Formats : {f}, {m} Mo au plus par fichier.' | t: { d: date(i.expire_le), f: i.formats, m: i.taille_max_mo } }}</span></div>

        @if (restants() > 0) {
          <label class="auth-bouton choisir" [class.occupe]="!!envoi()">
            @if (envoi()) { <span class="spinner-border spinner-border-sm" aria-hidden="true"></span>{{ 'Envoi de {n}…' | t: { n: envoi()! } }} }
            @else { <i class="ri-upload-2-line" aria-hidden="true"></i>{{ 'Choisir des fichiers' | t }} }
            <input type="file" class="visually-hidden" multiple [accept]="accept" [disabled]="!!envoi()" (change)="choisir($event)" data-test="fichiers-client">
          </label>
          @if (restants() <= 5) { <p class="petit">{{ 'Encore {n} fichier(s) possible(s) avec ce lien.' | t: { n: restants() } }}</p> }
        } @else {
          <div class="auth-alerte erreur" role="alert"><i class="ri-error-warning-line" aria-hidden="true"></i>
            <span>{{ 'Vous avez envoyé le nombre maximal de fichiers avec ce lien. Demandez un nouveau lien si besoin.' | t }}</span></div>
        }

        @for (e of erreurs(); track $index) {
          <div class="auth-alerte erreur" role="alert"><i class="ri-error-warning-line" aria-hidden="true"></i><span>{{ e.nom }} : {{ e.message | t }}</span></div>
        }
        @if (envoyes().length) {
          <h3 class="envoyes-titre">{{ 'Fichiers envoyés' | t }}</h3>
          <ul class="envoyes">
            @for (f of envoyes(); track $index) {
              <li data-test="fichier-envoye"><i class="ri-checkbox-circle-fill" aria-hidden="true"></i><span>{{ f.nom }}</span><small>{{ taille(f.taille) }}</small></li>
            }
          </ul>
        }
        <p class="petit mt-3">{{ 'Vos fichiers vont seulement à {n}. Vous ne voyez pas les autres documents du dossier.' | t: { n: i.entreprise } }}</p>
      }
    </app-auth-layout>
  `,
  styles: `
    .choisir { display: flex; align-items: center; justify-content: center; gap: .5rem; cursor: pointer; margin-top: .5rem; }
    .choisir.occupe { opacity: .75; cursor: wait; }
    .choisir:focus-within { outline: 3px solid var(--nj-lien); outline-offset: 2px; }
    .petit { font-size: .9rem; color: var(--nj-encre-douce); margin: .6rem 0 0; }
    .envoyes-titre { font-size: 1rem; font-weight: 700; color: var(--nj-encre); margin: 1.2rem 0 .5rem; }
    .envoyes { list-style: none; padding: 0; margin: 0; display: grid; gap: .35rem; }
    .envoyes li { display: flex; align-items: center; gap: .5rem; overflow-wrap: anywhere; }
    .envoyes i { color: var(--nj-succes); font-size: 1.2rem; }
    .envoyes small { color: var(--nj-encre-douce); margin-left: auto; white-space: nowrap; }
  `,
})
export class DepotPage implements OnInit {
  private route = inject(ActivatedRoute);
  private service = inject(BureauService);
  private readonly locale = inject(LOCALE_ID);

  readonly accept = ACCEPT_DOCUMENT;
  readonly chargement = signal(true);
  readonly invalide = signal(false);
  readonly infos = signal<InfosDepot | null>(null);
  readonly restants = signal(0);
  readonly envoi = signal<string | null>(null);
  readonly envoyes = signal<{ nom: string; taille: number }[]>([]);
  readonly erreurs = signal<{ nom: string; message: string }[]>([]);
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
    this.service.infosDepot(this.jeton).subscribe({
      next: (i) => { this.infos.set(i); this.restants.set(i.restants); this.chargement.set(false); },
      error: () => { this.invalide.set(true); this.chargement.set(false); },
    });
  }

  choisir(evenement: Event): void {
    const champ = evenement.target as HTMLInputElement;
    const fichiers = Array.from(champ.files ?? []);
    champ.value = '';
    this.erreurs.set([]);
    const valides = fichiers.filter((f) => {
      const refus = refusFichier(f);
      if (refus) this.erreurs.update((l) => [...l, { nom: f.name, message: refus }]);
      return !refus;
    });
    this.envoyerSuivant(valides);
  }

  private envoyerSuivant(reste: File[]): void {
    const f = reste[0];
    if (!f || this.restants() <= 0) { this.envoi.set(null); return; }
    this.envoi.set(f.name);
    this.service.deposer(this.jeton, f).subscribe({
      next: (r) => {
        this.envoyes.update((l) => [...l, r.fichier]);
        this.restants.set(r.restants);
        this.envoyerSuivant(reste.slice(1));
      },
      error: (e) => {
        if (e?.status === 404) { this.envoi.set(null); this.invalide.set(true); return; }
        this.erreurs.update((l) => [...l, { nom: f.name, message: messageErreurApi(e, 'Le fichier n\'a pas pu être envoyé.') }]);
        this.envoyerSuivant(reste.slice(1));
      },
    });
  }

  taille(octets: number): string {
    return tailleLisible(octets);
  }

  date(d: string): string {
    return formatDate(d, 'd MMMM y', this.locale);
  }
}
