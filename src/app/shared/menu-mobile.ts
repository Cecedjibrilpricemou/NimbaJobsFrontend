import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, ElementRef, PLATFORM_ID, WritableSignal, effect, inject } from '@angular/core';

/**
 * Comportement commun des menus mobiles (accueil, pages publiques, espaces) :
 * - la page ne défile plus derrière le menu ouvert (classe nj-menu-ouvert sur <body>) ;
 * - la touche Échap ferme le menu et rend le focus au bouton qui l'ouvre.
 * À appeler dans le constructeur du composant (contexte d'injection).
 */
export function comportementMenuMobile(ouvert: WritableSignal<boolean>, selecteurBouton: string): void {
  const document = inject(DOCUMENT);
  const hote = inject(ElementRef<HTMLElement>);
  const destroyRef = inject(DestroyRef);
  if (!isPlatformBrowser(inject(PLATFORM_ID))) return;

  effect(() => document.body.classList.toggle('nj-menu-ouvert', ouvert()));

  const surTouche = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !ouvert()) return;
    ouvert.set(false);
    (hote.nativeElement as HTMLElement).querySelector<HTMLElement>(selecteurBouton)?.focus();
  };
  document.addEventListener('keydown', surTouche);
  destroyRef.onDestroy(() => {
    document.removeEventListener('keydown', surTouche);
    document.body.classList.remove('nj-menu-ouvert');
  });
}
