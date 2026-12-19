import { Component, ElementRef, input, OnInit, output, signal, viewChildren } from '@angular/core';

/**
 * Saisie d'un code à usage unique (par défaut 6 chiffres), case par case.
 * Partagée par la double authentification (/verification) et le mot de
 * passe oublié (/mot-de-passe-oublie/code).
 *
 *  - passage automatique à la case suivante, retour arrière, flèches ;
 *  - collage du code entier et remplissage automatique du téléphone
 *    (autocomplete="one-time-code") ;
 *  - émet (complet) dès que toutes les cases sont remplies.
 *
 *   <app-saisie-code #saisie [enCours]="enCours()" [erreur]="!!erreur()" (complet)="valider($event)" />
 *   saisie.vider()  -> efface et replace le curseur dans la 1re case
 */
@Component({
  selector: 'app-saisie-code',
  template: `
    <fieldset class="cases-otp" [class.erreur]="erreur()" [disabled]="desactive()" [attr.aria-busy]="enCours()"
      [style.grid-template-columns]="'repeat(' + longueur() + ', 1fr)'">
      <legend class="visually-hidden">{{ libelle() }}</legend>
      @for (chiffre of chiffres(); track $index; let i = $index) {
      <input #caseCode type="text" inputmode="numeric" pattern="[0-9]*" [attr.maxlength]="longueur()"
        [attr.autocomplete]="i === 0 ? 'one-time-code' : 'off'"
        [value]="chiffre" [class.rempli]="chiffre !== ''" [readOnly]="enCours()"
        [attr.aria-label]="'Chiffre ' + (i + 1) + ' sur ' + longueur()"
        (input)="surSaisie(i, $event)" (keydown)="surTouche(i, $event)" (paste)="surCollage(i, $event)"
        (focus)="$any($event.target).select()">
      }
    </fieldset>
  `,
  styles: `
    .cases-otp { display: grid; gap: .5rem; border: 0; padding: 0; margin: 0 0 1rem; max-width: 420px; }
    .cases-otp input { width: 100%; min-width: 0; aspect-ratio: 1 / 1.2; max-height: 70px; text-align: center; font-size: 1.7rem;
                       font-weight: 700; font-family: var(--nj-police-titre); font-variant-numeric: tabular-nums; color: var(--gs-primaire-texte); background: var(--gs-surface);
                       caret-color: var(--nj-lien); border: 1.5px solid var(--gs-bordure); border-radius: 14px;
                       transition: border-color .15s, box-shadow .15s, transform .1s; }
    .cases-otp input:focus { outline: none; border-color: var(--nj-lien); box-shadow: 0 0 0 3px color-mix(in srgb, var(--nj-lien) 30%, transparent); }
    .cases-otp input.rempli { border-color: var(--nj-encre); }
    .cases-otp.erreur input { border-color: var(--gs-danger); animation: secousse .35s; }
    .cases-otp:disabled input { opacity: .6; }
    @keyframes secousse { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
    @media (prefers-reduced-motion: reduce) { .cases-otp.erreur input { animation: none; } }
  `,
})
export class SaisieCode implements OnInit {
  readonly longueur = input(6);
  readonly enCours = input(false);
  readonly desactive = input(false);
  readonly erreur = input(false);
  readonly libelle = input('Code à 6 chiffres');
  readonly complet = output<string>();
  /** Émis à chaque frappe (pour effacer un message d'erreur par exemple) */
  readonly saisie = output<void>();

  private readonly cases = viewChildren<ElementRef<HTMLInputElement>>('caseCode');
  readonly chiffres = signal<string[]>([]);

  ngOnInit(): void {
    this.chiffres.set(Array(this.longueur()).fill(''));
  }

  /** Efface toutes les cases et replace le curseur dans la première. */
  vider(): void {
    this.chiffres.set(Array(this.longueur()).fill(''));
    this.cases().forEach((c) => (c.nativeElement.value = ''));
    this.focus(0);
  }

  focus(index = 0): void {
    const champ = this.cases()[index]?.nativeElement;
    champ?.focus();
    champ?.select();
  }

  surSaisie(index: number, event: Event): void {
    const champ = event.target as HTMLInputElement;
    if (this.enCours()) return;
    const valeur = champ.value.replace(/\D/g, '');
    this.saisie.emit();

    if (valeur.length > 1) {
      this.remplirDepuis(index, valeur);
      return;
    }
    this.chiffres.update((c) => c.map((x, i) => (i === index ? valeur : x)));
    champ.value = valeur;
    if (valeur && index < this.longueur() - 1) this.focus(index + 1);
    this.emettreSiComplet();
  }

  surTouche(index: number, event: KeyboardEvent): void {
    if (event.key === 'Backspace' && !this.chiffres()[index] && index > 0) {
      event.preventDefault();
      this.chiffres.update((c) => c.map((x, i) => (i === index - 1 ? '' : x)));
      this.focus(index - 1);
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      this.focus(index - 1);
    } else if (event.key === 'ArrowRight' && index < this.longueur() - 1) {
      event.preventDefault();
      this.focus(index + 1);
    }
  }

  surCollage(index: number, event: ClipboardEvent): void {
    const texte = (event.clipboardData?.getData('text') ?? '').replace(/\D/g, '');
    if (!texte) return;
    event.preventDefault();
    this.remplirDepuis(index, texte);
  }

  private remplirDepuis(index: number, chiffres: string): void {
    this.chiffres.update((c) => c.map((x, i) => (i >= index && i - index < chiffres.length ? chiffres[i - index] : x)));
    this.focus(Math.min(index + chiffres.length, this.longueur() - 1));
    this.emettreSiComplet();
  }

  private emettreSiComplet(): void {
    const c = this.chiffres();
    if (c.length && c.every((x) => x !== '')) this.complet.emit(c.join(''));
  }
}
