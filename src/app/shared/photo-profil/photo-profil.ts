import { Component, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../statut-candidature';
import { TPipe } from '../preferences/traduction';

/**
 * Photo du profil candidat.
 *  - choisie au téléphone ou à l'ordinateur (JPG, PNG ou WebP, 5 Mo au plus) ;
 *  - recadrée en carré au centre et réduite (800 px au plus) dans le navigateur,
 *    puis envoyée en JPEG : la photo pèse peu et perd ses métadonnées (lieu, appareil) ;
 *  - stockée en privé : seul le candidat la voit ici. Elle n'apparaît sur le CV
 *    que pour un candidat « Professionnel » qui coche la case dans « Mon CV ».
 */
export const TYPES_PHOTO = ['image/jpeg', 'image/png', 'image/webp'];
export const TAILLE_MAX_PHOTO = 5 * 1024 * 1024;
export const COTE_MIN_PHOTO = 200;
const COTE_MAX_PHOTO = 800;

export function erreurPhoto(fichier: File): string | null {
  if (!TYPES_PHOTO.includes(fichier.type)) return 'Format non accepté : JPG, PNG ou WebP uniquement.';
  if (fichier.size > TAILLE_MAX_PHOTO) return 'La photo ne doit pas dépasser 5 Mo.';
  return null;
}

/** Carré central, réduit, en JPEG. Erreur si l'image est illisible ou trop petite. */
export async function preparerPhoto(fichier: File): Promise<File> {
  const image = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
  try {
    const cote = Math.min(image.width, image.height);
    if (cote < COTE_MIN_PHOTO) throw new Error(`La photo doit mesurer au moins ${COTE_MIN_PHOTO} × ${COTE_MIN_PHOTO} pixels.`);
    const sortie = Math.min(cote, COTE_MAX_PHOTO);
    const toile = document.createElement('canvas');
    toile.width = sortie;
    toile.height = sortie;
    const ctx = toile.getContext('2d');
    if (!ctx) throw new Error('Votre navigateur ne peut pas préparer la photo.');
    ctx.fillStyle = '#ffffff'; // fond blanc pour les images transparentes
    ctx.fillRect(0, 0, sortie, sortie);
    ctx.drawImage(image, (image.width - cote) / 2, (image.height - cote) / 2, cote, cote, 0, 0, sortie, sortie);
    const blob = await new Promise<Blob | null>((ok) => toile.toBlob(ok, 'image/jpeg', 0.85));
    if (!blob) throw new Error('Votre navigateur ne peut pas préparer la photo.');
    return new File([blob], 'photo.jpg', { type: 'image/jpeg', lastModified: Date.now() });
  } finally {
    image.close();
  }
}

@Component({
  selector: 'app-photo-profil',
  imports: [TPipe, RouterLink],
  template: `
    <section class="gs-carte p-3 p-md-4 mb-3 bloc-photo" aria-labelledby="titre-photo" data-test="bloc-photo">
      <div class="vignette" [class.vide]="!presente()">
        @if (url(); as src) { <img [src]="src" [alt]="'Ma photo' | t" width="88" height="88"> }
        @else { <i class="ri-user-3-line" aria-hidden="true"></i> }
      </div>
      <div class="flex-grow-1">
        <h5 id="titre-photo" class="section-form mb-1">{{ 'Ma photo' | t }}</h5>
        <p class="aide mb-0">
          @if (typeProfil() === 'professionnel') {
            {{ 'Visible par vous seul. Pour la mettre sur votre CV, cochez la case dans' | t }} <a routerLink="../mon-cv">{{ 'Mon CV' | t }}</a>.
          } @else {
            {{ 'Visible par vous seul. Seuls les profils « Professionnel » peuvent la mettre sur leur CV.' | t }}
          }
        </p>
        @if (erreur()) { <small class="text-danger d-block mt-1" role="alert">{{ erreur()! | t }}</small> }
      </div>
      <div class="d-flex flex-wrap gap-2">
        @if (presente()) {
        <button type="button" class="btn btn-outline-danger btn-sm" [disabled]="enCours()" (click)="retirer()" [attr.aria-label]="'Retirer la photo' | t">
          <i class="ri-delete-bin-line"></i></button>
        }
        <label class="btn btn-primary btn-sm mb-0" [class.disabled]="enCours()">
          @if (enCours()) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> }
          @else { <i class="ri-camera-line me-1"></i> }
          {{ (presente() ? 'Changer la photo' : 'Ajouter une photo') | t }}
          <input type="file" accept="image/jpeg,image/png,image/webp" class="visually-hidden" (change)="choisir($event)" [disabled]="enCours()">
        </label>
      </div>
    </section>
  `,
  styles: [`
    .bloc-photo { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; }
    .vignette { width: 88px; height: 88px; border-radius: 50%; overflow: hidden; flex-shrink: 0;
      display: grid; place-items: center; background: var(--gs-teinte); border: 1.5px solid var(--gs-bordure, #d8e1e4); }
    .vignette img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .vignette.vide i { font-size: 2.2rem; color: var(--gs-icone); }
  `],
})
export class PhotoProfil implements OnInit {
  private http = inject(HttpClient);
  private notifications = inject(NotificationService);
  private url_api = `${environment.API_BASE}/profile/photo`;

  /** Type du profil : seul « Professionnel » peut mettre la photo sur son CV */
  readonly typeProfil = input<string>('etudiant');
  readonly presente = signal(false);
  readonly url = signal<string | null>(null);
  readonly enCours = signal(false);
  readonly erreur = signal<string | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.liberer());
  }

  ngOnInit(): void {
    this.http.get(this.url_api, { responseType: 'blob' }).subscribe({
      next: (blob) => this.afficher(blob),
      error: () => this.presente.set(false),
    });
  }

  async choisir(evenement: Event): Promise<void> {
    const champ = evenement.target as HTMLInputElement;
    const fichier = champ.files?.[0];
    champ.value = ''; // permet de choisir à nouveau le même fichier
    if (fichier) await this.envoyer(fichier);
  }

  async envoyer(fichier: File): Promise<void> {
    this.erreur.set(erreurPhoto(fichier));
    if (this.erreur()) return;
    this.enCours.set(true);
    let pret: File;
    try {
      pret = await preparerPhoto(fichier);
    } catch (e) {
      this.enCours.set(false);
      this.erreur.set(e instanceof Error && e.message.includes('pixels') ? e.message : 'Cette image ne peut pas être lue. Essayez une autre photo.');
      return;
    }
    const donnees = new FormData();
    donnees.append('photo', pret);
    this.http.post<{ message: string }>(this.url_api, donnees).subscribe({
      next: (r) => {
        this.enCours.set(false);
        this.afficher(pret);
        this.notifications.succes(r.message);
      },
      error: (err) => {
        this.enCours.set(false);
        this.erreur.set(messageErreurApi(err, "La photo n'a pas pu être enregistrée."));
      },
    });
  }

  retirer(): void {
    this.enCours.set(true);
    this.http.delete<{ message: string }>(this.url_api).subscribe({
      next: (r) => {
        this.enCours.set(false);
        this.liberer();
        this.presente.set(false);
        this.notifications.info(r.message);
      },
      error: (err) => {
        this.enCours.set(false);
        this.notifications.erreur(messageErreurApi(err, "La photo n'a pas pu être retirée."));
      },
    });
  }

  private afficher(blob: Blob): void {
    this.liberer();
    this.url.set(typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : null);
    this.presente.set(true);
  }

  private liberer(): void {
    const ancienne = this.url();
    if (ancienne) URL.revokeObjectURL(ancienne);
    this.url.set(null);
  }
}
