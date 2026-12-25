import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, REQUEST, signal } from '@angular/core';
import { stockage } from '../stockage';

/**
 * Lot 10 — mode « économie de données » : pas de photos d'illustration,
 * caméra coupée au départ en visio. Le choix est gardé sur l'appareil
 * (stockage local + cookie lu par le rendu serveur, pour ne pas envoyer
 * les photos dans la page). Sans choix, on suit le réglage « économiseur
 * de données » du téléphone (en-tête Save-Data).
 */
const CLE = 'gs_economie';

@Injectable({ providedIn: 'root' })
export class EconomieDonnees {
  private document = inject(DOCUMENT);
  private navigateur = isPlatformBrowser(inject(PLATFORM_ID));
  private requete = inject(REQUEST, { optional: true });
  readonly actif = signal(this.lire());

  constructor() {
    this.marquer();
  }

  basculer(): void {
    this.changer(!this.actif());
  }

  changer(actif: boolean): void {
    this.actif.set(actif);
    if (this.navigateur) {
      const valeur = actif ? '1' : '0';
      stockage.setItem(CLE, valeur);
      this.document.cookie = `${CLE}=${valeur}; path=/; max-age=31536000; SameSite=Lax`;
    }
    this.marquer();
  }

  private lire(): boolean {
    if (this.navigateur) {
      const choix = stockage.getItem(CLE) ?? this.cookie(this.document.cookie);
      if (choix === '1' || choix === '0') return choix === '1';
      return !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    }
    const choix = this.cookie(this.requete?.headers.get('cookie') ?? '');
    if (choix === '1' || choix === '0') return choix === '1';
    return this.requete?.headers.get('save-data')?.toLowerCase() === 'on';
  }

  private cookie(cookies: string): string | null {
    return new RegExp(`(?:^|;\\s*)${CLE}=([01])`).exec(cookies)?.[1] ?? null;
  }

  private marquer(): void {
    this.document.documentElement.setAttribute('data-economie', this.actif() ? 'oui' : 'non');
  }
}
