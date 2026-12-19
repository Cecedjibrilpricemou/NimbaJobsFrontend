import { Component, computed, ElementRef, forwardRef, inject, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { TPipe } from '../preferences/traduction';
import { GroupePays } from '../pays-du-monde';
import { chercherPays, paysExact } from './recherche-pays';

/**
 * Choix d'un pays en tapant quelques lettres (« can » -> Canada, « cote » -> Côte d'Ivoire),
 * accents et majuscules ignorés, résultats rangés par continent.
 * S'utilise comme un champ de formulaire : <app-choix-pays idChamp="pays" formControlName="pays" [groupes]="…" />
 * Clavier : flèches pour parcourir, Entrée pour choisir, Échap pour refermer.
 */
@Component({
  selector: 'app-choix-pays',
  imports: [TPipe],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ChoixPays), multi: true }],
  templateUrl: './choix-pays.html',
  styleUrl: './choix-pays.css',
})
export class ChoixPays implements ControlValueAccessor {
  private readonly hote = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly groupes = input.required<readonly GroupePays[]>();
  /** id du champ (pour le <label for="…">) */
  readonly idChamp = input('pays');
  readonly invalide = input(false);
  readonly placeholder = input('Tapez pour chercher un pays');

  /** Pays choisi (valeur du formulaire) et texte affiché dans le champ */
  readonly valeur = signal('');
  readonly texte = signal('');
  private readonly saisie = signal('');
  readonly ouvert = signal(false);
  readonly actif = signal(-1);
  readonly desactive = signal(false);

  readonly resultats = computed(() => chercherPays(this.groupes(), this.saisie()));
  private readonly options = computed(() => this.resultats().flatMap((g) => g.options));
  /** Titres de continent seulement s'il y en a plusieurs */
  readonly plusieursContinents = computed(() => this.groupes().length > 1);

  private changer: (valeur: string) => void = () => {};
  private toucher: () => void = () => {};

  writeValue(valeur: string | null): void {
    this.valeur.set(valeur ?? '');
    this.texte.set(valeur ?? '');
  }
  registerOnChange(fn: (valeur: string) => void): void {
    this.changer = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.toucher = fn;
  }
  setDisabledState(desactive: boolean): void {
    this.desactive.set(desactive);
  }

  /** Ouverture : toute la liste, le pays déjà choisi en surbrillance */
  ouvrir(): void {
    if (this.ouvert()) return;
    this.saisie.set('');
    this.ouvert.set(true);
    const courant = this.options().find((o) => o.pays === this.valeur());
    this.activer(courant ? courant.index : 0);
    // Téléphone : le champ remonte en haut de l'écran pour que la liste ne soit pas cachée par le clavier
    if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 575.98px)').matches) {
      this.hote.nativeElement.querySelector('.champ')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  }

  taper(texte: string): void {
    this.texte.set(texte);
    this.saisie.set(texte);
    this.ouvert.set(true);
    this.activer(this.options().length ? 0 : -1);
  }

  clavier(e: KeyboardEvent): void {
    const nombre = this.options().length;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        e.preventDefault();
        if (!this.ouvert()) return this.ouvrir();
        if (!nombre) return;
        this.activer((this.actif() + (e.key === 'ArrowDown' ? 1 : -1) + nombre) % nombre);
        break;
      case 'Enter':
        // Entrée choisit le pays en surbrillance, sans envoyer le formulaire
        if (!this.ouvert()) return;
        e.preventDefault();
        if (this.actif() >= 0) this.choisir(this.options()[this.actif()].pays);
        break;
      case 'Escape':
        if (!this.ouvert()) return;
        e.preventDefault();
        e.stopPropagation();
        this.fermer();
        this.texte.set(this.valeur());
        break;
    }
  }

  choisir(pays: string): void {
    this.fermer();
    this.texte.set(pays);
    if (pays !== this.valeur()) {
      this.valeur.set(pays);
      this.changer(pays);
    }
  }

  /** En quittant le champ : nom complet tapé -> choisi ; champ vidé -> aucun pays ; sinon le choix précédent revient */
  quitter(): void {
    this.fermer();
    const exact = paysExact(this.groupes(), this.texte());
    if (exact) this.choisir(exact);
    else if (!this.texte().trim()) {
      if (this.valeur()) {
        this.valeur.set('');
        this.changer('');
      }
    } else this.texte.set(this.valeur());
    this.toucher();
  }

  private fermer(): void {
    this.ouvert.set(false);
    this.actif.set(-1);
  }

  private activer(index: number): void {
    this.actif.set(index);
    // L'option en surbrillance reste visible : seule la liste défile, pas la page
    setTimeout(() => {
      const liste = this.hote.nativeElement.querySelector<HTMLElement>('.liste');
      const option = this.hote.nativeElement.querySelector<HTMLElement>(`#${this.idChamp()}-option-${index}`);
      if (!liste || !option) return;
      if (option.offsetTop < liste.scrollTop) liste.scrollTop = option.offsetTop - 30;
      else if (option.offsetTop + option.offsetHeight > liste.scrollTop + liste.clientHeight) {
        liste.scrollTop = option.offsetTop + option.offsetHeight - liste.clientHeight;
      }
    });
  }
}
