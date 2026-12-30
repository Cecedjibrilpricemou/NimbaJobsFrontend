import { TPipe } from '../../shared/preferences/traduction';
import { Component, DestroyRef, effect, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, filter, of, switchMap, tap } from 'rxjs';
import { PlusService } from '../../services/plus/plus-service';
import { ContenuCv, CvService, EtatCv, ExperienceCv, FormationCv, LangueCv, MODELES_CV, NIVEAUX_LANGUE } from '../../services/cv/cv-service';
import { NotificationService } from '../../services/notification/notification-service';
import { enregistrerFichier } from '../../services/candidature/candidature-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { Confirmation } from '../../shared/confirmation/confirmation';

const MOIS = /^\d{4}-(0[1-9]|1[0-2])$/;
const LIEN = /^https?:\/\/\S+$/i;
/** Largeur d'une page A4 à l'écran (96 ppp) : l'aperçu est mis à l'échelle de la colonne */
const LARGEUR_A4 = 794;

/**
 * Point 4 — « Mon CV » : le candidat complète ses expériences, formations,
 * langues et liens ; l'aperçu se met à jour pendant la saisie. Le PDF et
 * l'aperçu sortent du même modèle (API), ce qui est vu est ce qui est envoyé.
 * Nom, contact, compétences et présentation viennent de « Mon profil ».
 */
@Component({
  selector: 'app-mon-cv',
  imports: [TPipe, ReactiveFormsModule, RouterLink, DatePipe, Confirmation],
  templateUrl: './mon-cv.html',
  styleUrl: './mon-cv.css',
})
export class MonCv implements OnInit {
  private cvService = inject(CvService);
  private notifications = inject(NotificationService);
  private fb = inject(FormBuilder);
  private sanitizer = inject(DomSanitizer);
  private destroyRef = inject(DestroyRef);

  readonly NIVEAUX_LANGUE = NIVEAUX_LANGUE;
  readonly MODELES = MODELES_CV;
  private plusService = inject(PlusService);
  /** Lot 11.2 : le modèle Élégant s'enregistre seulement avec Plus */
  readonly estPlus = signal(false);

  readonly chargement = signal(true);
  readonly sansProfil = signal(false);
  readonly etat = signal<EtatCv | null>(null);
  readonly enregistrement = signal(false);
  readonly telechargement = signal(false);
  readonly utilisation = signal(false);
  readonly confirmerRemplacement = signal(false);

  /** Aperçu : HTML renvoyé par l'API (texte échappé côté serveur), affiché dans un cadre
   *  isolé (sandbox) : aucun script ne peut s'y exécuter */
  readonly apercuHtml = signal<SafeHtml | null>(null);
  readonly apercuEnCours = signal(false);
  readonly apercuEnAttente = signal(false);
  readonly echelle = signal(0.5);
  private readonly cadre = viewChild<ElementRef<HTMLElement>>('cadreApercu');

  readonly form: FormGroup = this.fb.group({
    cv_modele: ['classique'],
    photo_cv: [false],
    experiences: this.fb.array<FormGroup>([]),
    formations: this.fb.array<FormGroup>([]),
    langues: this.fb.array<FormGroup>([]),
    liens: this.fb.group({
      linkedin: ['', Validators.pattern(LIEN)],
      github: ['', Validators.pattern(LIEN)],
      portfolio: ['', Validators.pattern(LIEN)],
    }),
  });

  get experiences(): FormArray<FormGroup> { return this.form.get('experiences') as FormArray<FormGroup>; }
  get formations(): FormArray<FormGroup> { return this.form.get('formations') as FormArray<FormGroup>; }
  get langues(): FormArray<FormGroup> { return this.form.get('langues') as FormArray<FormGroup>; }

  constructor() {
    // Mise à l'échelle de l'aperçu A4 selon la largeur de la colonne (le cadre
    // n'existe qu'une fois les données chargées : on l'observe dès qu'il apparaît)
    effect((nettoyer) => {
      const element = this.cadre()?.nativeElement;
      if (!element || typeof ResizeObserver === 'undefined') return;
      const observateur = new ResizeObserver(([entree]) => this.echelle.set(entree.contentRect.width / LARGEUR_A4));
      observateur.observe(element);
      nettoyer(() => observateur.disconnect());
    });
  }

  ngOnInit(): void {
    this.plusService.etat().subscribe({ next: (e) => this.estPlus.set(e.actif), error: () => this.estPlus.set(false) });
    this.cvService.lire().subscribe({
      next: (etat) => {
        this.etat.set(etat);
        this.remplir(etat);
        this.chargement.set(false);
        this.ecouterSaisie();
        this.rafraichirApercu();
      },
      error: (err) => {
        this.sansProfil.set(err?.status === 404);
        this.chargement.set(false);
      },
    });
  }

  // ------------------------------------------------------------------ listes

  ajouterExperience(e?: Partial<ExperienceCv>): void {
    const groupe = this.fb.group({
      poste: [e?.poste ?? '', [Validators.required, Validators.maxLength(150)]],
      structure: [e?.structure ?? '', [Validators.required, Validators.maxLength(150)]],
      lieu: [e?.lieu ?? '', Validators.maxLength(100)],
      debut: [e?.debut ?? '', [Validators.required, Validators.pattern(MOIS)]],
      fin: [e?.fin ?? '', Validators.pattern(MOIS)],
      en_cours: [e?.en_cours ?? false],
      description: [e?.description ?? '', Validators.maxLength(1000)],
    });
    // "Poste actuel" : pas de date de fin
    groupe.controls.en_cours.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((actuel) => {
      const fin = groupe.controls.fin;
      if (actuel) { fin.setValue(''); fin.disable(); } else fin.enable();
    });
    if (e?.en_cours) groupe.controls.fin.disable();
    this.experiences.push(groupe);
  }

  ajouterFormation(f?: Partial<FormationCv>): void {
    this.formations.push(this.fb.group({
      diplome: [f?.diplome ?? '', [Validators.required, Validators.maxLength(150)]],
      etablissement: [f?.etablissement ?? '', [Validators.required, Validators.maxLength(150)]],
      debut: [f?.debut ?? null, [Validators.min(1960), Validators.max(2100)]],
      fin: [f?.fin ?? null, [Validators.min(1960), Validators.max(2100)]],
      details: [f?.details ?? '', Validators.maxLength(300)],
    }));
  }

  ajouterLangue(l?: Partial<LangueCv>): void {
    this.langues.push(this.fb.group({
      langue: [l?.langue ?? '', [Validators.required, Validators.maxLength(50)]],
      niveau: [l?.niveau ?? 'Courant', Validators.required],
    }));
  }

  retirer(liste: FormArray, index: number): void {
    liste.removeAt(index);
    liste.markAsDirty();
  }

  /** Monte ou descend un élément (l'ordre d'affichage suit les dates, mais garde la saisie lisible) */
  deplacer(liste: FormArray, index: number, sens: -1 | 1): void {
    const cible = index + sens;
    if (cible < 0 || cible >= liste.length) return;
    const element = liste.at(index);
    liste.removeAt(index, { emitEvent: false });
    liste.insert(cible, element);
  }

  invalide(groupe: FormGroup, champ: string): boolean {
    const c = groupe.get(champ);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  // ------------------------------------------------------------------ actions

  enregistrer(apres?: () => void): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.notifications.avertissement('Vérifiez les champs signalés en rouge.');
      return;
    }
    this.enregistrement.set(true);
    this.cvService.enregistrer(this.contenu()).subscribe({
      next: () => {
        this.enregistrement.set(false);
        this.form.markAsPristine();
        if (apres) apres();
        else this.notifications.succes('CV enregistré.');
      },
      error: (err) => {
        this.enregistrement.set(false);
        this.notifications.erreur(messageErreurApi(err, "Le CV n'a pas pu être enregistré."));
      },
    });
  }

  telecharger(): void {
    this.enregistrer(() => {
      this.telechargement.set(true);
      this.cvService.telecharger().subscribe({
        next: (blob) => {
          this.telechargement.set(false);
          enregistrerFichier(blob, 'mon-cv.pdf');
        },
        error: (err) => {
          this.telechargement.set(false);
          this.notifications.erreur(messageErreurApi(err, 'Le PDF n’a pas pu être créé.'));
        },
      });
    });
  }

  /** Un CV déjà envoyé à la main (pas généré ici) est remplacé : on demande d'abord */
  demanderUtilisation(): void {
    const e = this.etat();
    if (e?.a_un_cv && !e.cv_genere_le) this.confirmerRemplacement.set(true);
    else this.utiliser();
  }

  utiliser(): void {
    this.confirmerRemplacement.set(false);
    this.enregistrer(() => {
      this.utilisation.set(true);
      this.cvService.utiliser().subscribe({
        next: (r) => {
          this.utilisation.set(false);
          this.etat.update((e) => (e ? { ...e, a_un_cv: true, cv_genere_le: r.cv_genere_le } : e));
          this.notifications.succes(r.message);
        },
        error: (err) => {
          this.utilisation.set(false);
          this.notifications.erreur(messageErreurApi(err, 'Le CV n’a pas pu être enregistré dans votre profil.'));
        },
      });
    });
  }

  // ------------------------------------------------------------------ aperçu

  private ecouterSaisie(): void {
    this.form.valueChanges
      .pipe(
        tap(() => this.apercuEnAttente.set(this.form.invalid)),
        debounceTime(700),
        filter(() => this.form.valid),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => this.rafraichirApercu());
  }

  private rafraichirApercu(): void {
    this.apercuEnCours.set(true);
    of(this.contenu())
      .pipe(
        switchMap((c) => this.cvService.apercu(c)),
        catchError(() => of(null))
      )
      .subscribe((html) => {
        this.apercuEnCours.set(false);
        if (html === null) return; // aperçu indisponible : on garde le précédent
        this.apercuHtml.set(this.sanitizer.bypassSecurityTrustHtml(html));
      });
  }

  // ------------------------------------------------------------------ données

  private remplir(etat: EtatCv): void {
    etat.experiences.forEach((e) => this.ajouterExperience(e));
    etat.formations.forEach((f) => this.ajouterFormation(f));
    etat.langues.forEach((l) => this.ajouterLangue(l));
    this.form.patchValue({ cv_modele: etat.cv_modele, photo_cv: !!etat.photo_cv, liens: { linkedin: '', github: '', portfolio: '', ...etat.liens } }, { emitEvent: false });
  }

  /** Valeurs envoyées à l'API : champs vides retirés, années en nombres */
  private contenu(): ContenuCv {
    const v = this.form.getRawValue();
    const texte = (t: string | null) => (t ?? '').trim() || null;
    const annee = (a: unknown) => (a === null || a === '' ? null : Number(a));
    return {
      cv_modele: v.cv_modele,
      // La case n'est envoyée que si elle est proposée (« Professionnel » avec une photo)
      ...(this.etat()?.photo_possible ? { photo_cv: !!v.photo_cv } : {}),
      experiences: v.experiences.map((e: any) => ({
        poste: e.poste.trim(), structure: e.structure.trim(), lieu: texte(e.lieu), debut: e.debut,
        fin: e.en_cours ? null : texte(e.fin), en_cours: !!e.en_cours, description: texte(e.description),
      })),
      formations: v.formations.map((f: any) => ({
        diplome: f.diplome.trim(), etablissement: f.etablissement.trim(), debut: annee(f.debut), fin: annee(f.fin), details: texte(f.details),
      })),
      langues: v.langues.map((l: any) => ({ langue: l.langue.trim(), niveau: l.niveau })),
      liens: Object.fromEntries(Object.entries(v.liens).filter(([, url]) => !!(url as string)?.trim()).map(([k, url]) => [k, (url as string).trim()])),
    };
  }
}
