import { TPipe } from '../../shared/preferences/traduction';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormArray, FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { EmplacementPhoto, ParametresService, ParametresSite } from '../../services/parametres/parametres-service';
import { MotDePasse } from '../../shared/mot-de-passe/mot-de-passe';
import { SecuriteApplication } from '../../shared/securite-application/securite-application';
import { Logo } from '../../shared/logo/logo';
import { messageErreurApi } from '../../shared/statut-candidature';

type Onglet = 'identite' | 'contact' | 'accueil' | 'faq' | 'securite';

/** Lien web en https (même règle que l'API : url:https) */
const HTTPS = /^https:\/\/.+/;
/** Téléphone : chiffres, espaces, +, tirets et parenthèses */
const TELEPHONE = /^\+?[0-9 ()-]{6,30}$/;

/**
 * Admin > Paramètres : tout ce qui est écrit sur le site et qui doit pouvoir
 * changer sans toucher au code (nom de la plateforme, logo, contact, textes
 * de l'accueil, FAQ) + sécurité du compte admin.
 *
 * Fonctionnement :
 *  - un seul formulaire pour tous les onglets, un seul bouton "Enregistrer" ;
 *  - seuls les champs modifiés sont envoyés à l'API ;
 *  - après enregistrement, le site entier se met à jour immédiatement
 *    (ParametresService.p est un signal partagé par toutes les pages) ;
 *  - le logo est envoyé dès qu'on le choisit (indépendant du bouton).
 */
@Component({
  selector: 'app-parametreadmin',
  imports: [TPipe, ReactiveFormsModule, MotDePasse, SecuriteApplication, Logo, RouterLink],
  templateUrl: './parametreadmin.html',
  styleUrl: './parametreadmin.css',
})
export class Parametreadmin implements OnInit {
  private fb = inject(FormBuilder);
  private notifications = inject(NotificationService);
  readonly parametres = inject(ParametresService);
  readonly session = inject(AuthService).session;

  readonly onglet = signal<Onglet>('identite');
  readonly onglets: { id: Onglet; libelle: string; icone: string }[] = [
    { id: 'identite', libelle: 'Identité & logo', icone: 'ri-palette-line' },
    { id: 'contact', libelle: 'Contact & réseaux', icone: 'ri-contacts-book-line' },
    { id: 'accueil', libelle: "Page d'accueil", icone: 'ri-home-4-line' },
    { id: 'faq', libelle: 'FAQ', icone: 'ri-question-answer-line' },
    { id: 'securite', libelle: 'Sécurité', icone: 'ri-lock-password-line' },
  ];

  readonly enregistrement = signal(false);
  readonly envoiLogo = signal(false);
  /** Photo du site en cours d'envoi (une à la fois) */
  readonly envoiPhoto = signal<EmplacementPhoto | null>(null);
  readonly GROUPES_PHOTOS: { titre: string; emplacements: { id: EmplacementPhoto; libelle: string }[] }[] = [
    { titre: "Photos de l'accueil", emplacements: [
      { id: 'accueil_1', libelle: 'Haut de page : grande photo' },
      { id: 'accueil_2', libelle: 'Haut de page : photo 2' },
      { id: 'accueil_3', libelle: 'Haut de page : photo 3' },
      { id: 'entreprises', libelle: 'Bloc « Entreprises »' },
    ] },
    { titre: 'Photos des pages de connexion', emplacements: [
      { id: 'connexion', libelle: 'Connexion et inscription des candidats' },
      { id: 'connexion_pro', libelle: 'Connexion et inscription des entreprises' },
    ] },
  ];

  readonly form = this.fb.nonNullable.group({
    // Identité
    nom_plateforme: ['', [Validators.required, Validators.maxLength(60)]],
    slogan: ['', [Validators.required, Validators.maxLength(120)]],
    description_courte: ['', [Validators.required, Validators.maxLength(300)]],
    titre_onglet: ['', [Validators.required, Validators.maxLength(80)]],
    // Contact & réseaux (vide = non affiché sur le site)
    telephone: ['', [Validators.pattern(TELEPHONE)]],
    email_contact: ['', [Validators.email, Validators.maxLength(120)]],
    adresse: ['', [Validators.maxLength(150)]],
    facebook: ['', [Validators.pattern(HTTPS)]],
    linkedin: ['', [Validators.pattern(HTTPS)]],
    instagram: ['', [Validators.pattern(HTTPS)]],
    whatsapp: ['', [Validators.pattern(/^\+?[0-9 ]{6,30}$/)]],
    // Accueil
    accueil_titre_1: ['', [Validators.required, Validators.maxLength(80)]],
    accueil_titre_2: ['', [Validators.maxLength(80)]],
    accueil_sous_titre: ['', [Validators.required, Validators.maxLength(400)]],
    etudiants_titre: ['', [Validators.required, Validators.maxLength(80)]],
    etudiants_points: this.fb.nonNullable.array<FormControl<string>>([]),
    entreprises_titre: ['', [Validators.required, Validators.maxLength(80)]],
    entreprises_points: this.fb.nonNullable.array<FormControl<string>>([]),
    cta_titre: ['', [Validators.required, Validators.maxLength(80)]],
    cta_texte: ['', [Validators.maxLength(200)]],
    // FAQ
    faq: this.fb.array<FormGroup<{ q: FormControl<string>; r: FormControl<string> }>>([]),
  });

  /** Onglets contenant une erreur (pastille rouge) */
  readonly erreursParOnglet = signal<Record<string, boolean>>({});

  get etudiantsPoints() { return this.form.controls.etudiants_points; }
  get entreprisesPoints() { return this.form.controls.entreprises_points; }
  get faq() { return this.form.controls.faq; }

  ngOnInit(): void {
    this.remplir(this.parametres.p());
  }

  // ---------------- Remplissage ----------------
  private remplir(p: ParametresSite): void {
    const listes = ['etudiants_points', 'entreprises_points', 'faq'];
    const simples = Object.fromEntries(
      Object.keys(this.form.controls).filter((k) => !listes.includes(k)).map((k) => [k, (p as any)[k] ?? ''])
    );
    this.form.patchValue(simples);

    this.etudiantsPoints.clear();
    p.etudiants_points.forEach((t) => this.etudiantsPoints.push(this.point(t)));
    this.entreprisesPoints.clear();
    p.entreprises_points.forEach((t) => this.entreprisesPoints.push(this.point(t)));
    this.faq.clear();
    p.faq.forEach((item) => this.faq.push(this.question(item.q, item.r)));

    this.form.markAsPristine();
  }

  private point(texte = '') {
    return this.fb.nonNullable.control(texte, [Validators.required, Validators.maxLength(150)]);
  }

  private question(q = '', r = '') {
    return this.fb.nonNullable.group({
      q: [q, [Validators.required, Validators.maxLength(200)]],
      r: [r, [Validators.required, Validators.maxLength(1000)]],
    });
  }

  // ---------------- Listes (points, FAQ) ----------------
  ajouterPoint(liste: FormArray<FormControl<string>>): void {
    if (liste.length >= 6) return;
    liste.push(this.point());
    liste.markAsDirty();
  }

  retirer(liste: FormArray, index: number): void {
    liste.removeAt(index);
    liste.markAsDirty();
  }

  ajouterQuestion(): void {
    if (this.faq.length >= 15) return;
    this.faq.push(this.question());
    this.faq.markAsDirty();
  }

  /** Monte / descend une question dans la FAQ */
  deplacer(index: number, sens: -1 | 1): void {
    const cible = index + sens;
    if (cible < 0 || cible >= this.faq.length) return;
    const element = this.faq.at(index);
    this.faq.removeAt(index);
    this.faq.insert(cible, element);
    this.faq.markAsDirty();
  }

  invalide(chemin: string): boolean {
    const c = this.form.get(chemin);
    return !!c && c.touched && c.invalid;
  }

  // ---------------- Enregistrement ----------------
  enregistrer(): void {
    this.form.markAllAsTouched();
    this.calculerErreurs();
    if (this.form.invalid) {
      this.notifications.avertissement('Certains champs sont invalides (onglets marqués en rouge).');
      return;
    }

    // On n'envoie que les champs modifiés ; texte vide = null (non affiché)
    const modifies: Record<string, unknown> = {};
    for (const [cle, ctrl] of Object.entries(this.form.controls)) {
      if (!ctrl.dirty) continue;
      const v = ctrl.getRawValue();
      modifies[cle] = typeof v === 'string' ? v.trim() || null : v;
    }
    if (Object.keys(modifies).length === 0) {
      this.notifications.info('Aucune modification à enregistrer.');
      return;
    }

    this.enregistrement.set(true);
    this.parametres.enregistrer(modifies as Partial<ParametresSite>).subscribe({
      next: (p) => {
        this.enregistrement.set(false);
        this.remplir(p);
        this.notifications.succes('Paramètres enregistrés : le site est à jour.');
      },
      error: (err) => {
        this.enregistrement.set(false);
        this.notifications.erreur(messageErreurApi(err, "L'enregistrement a échoué."));
      },
    });
  }

  annuler(): void {
    this.remplir(this.parametres.p());
    this.erreursParOnglet.set({});
  }

  private calculerErreurs(): void {
    const c = this.form.controls;
    this.erreursParOnglet.set({
      identite: [c.nom_plateforme, c.slogan, c.description_courte, c.titre_onglet].some((x) => x.invalid),
      contact: [c.telephone, c.email_contact, c.adresse, c.facebook, c.linkedin, c.instagram, c.whatsapp].some((x) => x.invalid),
      accueil: [c.accueil_titre_1, c.accueil_titre_2, c.accueil_sous_titre, c.etudiants_titre, c.etudiants_points,
                c.entreprises_titre, c.entreprises_points, c.cta_titre, c.cta_texte].some((x) => x.invalid),
      faq: c.faq.invalid,
    });
  }

  // ---------------- Logo ----------------
  choisirLogo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const fichier = input.files?.[0];
    input.value = '';
    if (!fichier) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(fichier.type)) {
      this.notifications.erreur('Le logo doit être une image PNG, JPG ou WebP.');
      return;
    }
    if (fichier.size > 1024 * 1024) {
      this.notifications.erreur('Le logo ne doit pas dépasser 1 Mo.');
      return;
    }

    this.envoiLogo.set(true);
    this.parametres.envoyerLogo(fichier).subscribe({
      next: () => {
        this.envoiLogo.set(false);
        this.notifications.succes('Logo mis à jour sur tout le site.');
      },
      error: (err) => {
        this.envoiLogo.set(false);
        this.notifications.erreur(messageErreurApi(err, "L'envoi du logo a échoué."));
      },
    });
  }

  // ---------------- Photos du site ----------------
  /** Vrai si l'admin a remplacé la photo d'origine de cet emplacement */
  photoPersonnalisee(emplacement: EmplacementPhoto): boolean {
    return !!this.parametres.p()[`photo_${emplacement}`];
  }

  choisirPhoto(emplacement: EmplacementPhoto, event: Event): void {
    const input = event.target as HTMLInputElement;
    const fichier = input.files?.[0];
    input.value = '';
    if (!fichier) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(fichier.type)) {
      this.notifications.erreur('La photo doit être une image JPG, PNG ou WebP.');
      return;
    }
    if (fichier.size > 2 * 1024 * 1024) {
      this.notifications.erreur('La photo ne doit pas dépasser 2 Mo.');
      return;
    }

    this.envoiPhoto.set(emplacement);
    this.parametres.envoyerPhoto(emplacement, fichier).subscribe({
      next: () => {
        this.envoiPhoto.set(null);
        this.notifications.succes('Photo mise à jour sur le site.');
      },
      error: (err) => {
        this.envoiPhoto.set(null);
        this.notifications.erreur(messageErreurApi(err, "L'envoi de la photo a échoué."));
      },
    });
  }

  retablirPhoto(emplacement: EmplacementPhoto): void {
    this.envoiPhoto.set(emplacement);
    this.parametres.retablirPhoto(emplacement).subscribe({
      next: () => {
        this.envoiPhoto.set(null);
        this.notifications.succes("Photo d'origine rétablie.");
      },
      error: (err) => {
        this.envoiPhoto.set(null);
        this.notifications.erreur(messageErreurApi(err, 'Le retour à la photo d’origine a échoué.'));
      },
    });
  }

  supprimerLogo(): void {
    this.envoiLogo.set(true);
    this.parametres.supprimerLogo().subscribe({
      next: () => {
        this.envoiLogo.set(false);
        this.notifications.succes("Logo supprimé : l'icône par défaut est rétablie.");
      },
      error: (err) => {
        this.envoiLogo.set(false);
        this.notifications.erreur(messageErreurApi(err, 'La suppression a échoué.'));
      },
    });
  }
}
