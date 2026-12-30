import { Component, computed, input } from '@angular/core';
import { environment } from '../../../environments/environment';
import { TPipe } from '../preferences/traduction';
import { urlRetourSure } from '../connexion';

/**
 * Connexion et inscription avec un compte Google (candidats et entreprises,
 * jamais le back-office). Le bouton part vers l'API, qui envoie chez Google ;
 * au retour, la page reçoit un code à usage unique (?google=…) ou un code
 * d'inscription (?google_inscription=…), jamais le jeton dans l'adresse.
 */
export type EspaceGoogle = 'candidat' | 'pro';

/** Messages des erreurs renvoyées au retour (?google_erreur=…) */
export const ERREURS_GOOGLE: Record<string, string> = {
  annule: 'Connexion avec Google annulée.',
  email_non_verifie: "Google n'a pas confirmé cette adresse email. Connectez-vous avec votre email et votre mot de passe.",
  admin: 'Ce compte se connecte avec son email et son mot de passe.',
  expire: 'Cette inscription avec Google a expiré. Recommencez.',
  echec: 'La connexion avec Google a échoué. Réessayez.',
};

export function messageErreurGoogle(code: string | null): string | null {
  return code ? ERREURS_GOOGLE[code] ?? ERREURS_GOOGLE['echec'] : null;
}

export function urlGoogle(espace: EspaceGoogle, offre?: number | null): string {
  return `${environment.API_BASE}/auth/google/redirection?espace=${espace}` + (offre ? `&offre=${offre}` : '');
}

/** Page à rouvrir après Google (même onglet : sessionStorage). */
const CLE_RETOUR = 'google_retour';

export function memoriserRetourGoogle(url: string | null): void {
  const sure = urlRetourSure(url);
  if (sure) sessionStorage.setItem(CLE_RETOUR, sure);
  else sessionStorage.removeItem(CLE_RETOUR);
}

export function reprendreRetourGoogle(): string | null {
  const url = sessionStorage.getItem(CLE_RETOUR);
  sessionStorage.removeItem(CLE_RETOUR);
  return urlRetourSure(url);
}

@Component({
  selector: 'app-bouton-google',
  imports: [TPipe],
  template: `
    <a class="bouton-google" [href]="adresse()" (click)="partir()">
      <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
      </svg>
      <span>{{ libelle() | t }}</span>
    </a>
  `,
  styles: [`
    .bouton-google { display: flex; align-items: center; justify-content: center; gap: .65rem; width: 100%; height: 52px;
      border: 1.5px solid var(--nj-bordure); border-radius: 12px; background: var(--nj-surface); color: var(--nj-encre);
      font-weight: 600; font-size: 1rem; text-decoration: none; transition: border-color .15s; }
    .bouton-google:hover { border-color: var(--nj-encre); color: var(--nj-encre); }
    .bouton-google:focus-visible { outline: 3px solid var(--nj-lien); outline-offset: 2px; }
  `],
})
export class BoutonGoogle {
  readonly espace = input.required<EspaceGoogle>();
  readonly offre = input<number | null>(null);
  /** Page à rouvrir après la connexion (offre où postuler…) */
  readonly retour = input<string | null>(null);
  readonly libelle = input('Continuer avec Google');

  readonly adresse = computed(() => urlGoogle(this.espace(), this.offre()));

  partir(): void {
    memoriserRetourGoogle(this.retour());
  }
}
