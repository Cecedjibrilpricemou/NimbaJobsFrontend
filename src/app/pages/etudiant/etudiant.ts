import { TPipe } from '../../shared/preferences/traduction';
import { pageDeCompte } from '../../shared/seo';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { urlRetourSure } from '../../shared/connexion';
import { catchError, debounceTime, distinctUntilChanged, filter, map, of, pairwise, startWith, switchMap } from 'rxjs';
import { EtudiantService } from '../../services/Inscription/etudiant-service';
import { AuthService } from '../../services/Auth/auth-service';
import { InscriptionGoogle, TokenUser } from '../../models/user/user-model';
import { BoutonGoogle, reprendreRetourGoogle } from '../../shared/google/google';
import { DOMAINES, TYPES_PROFIL } from '../../shared/type-offre';
import { ArgumentAuth, AuthLayout, forceMotDePasse } from '../../shared/auth-layout/auth-layout';
import {
  AGE_MIN, ageSuffisant, anneesDiplome, anneesNaissance, CHAMPS_FACULTATIFS, CHAMPS_PAR_TYPE, dateValide, DIPLOMES, EXPERIENCES,
  GENRES, INDICATIFS, MOIS, NIVEAUX_ETUDIANT, PAYS, PROFILS, TypeProfil,
} from '../../shared/profil-candidat';

const CHAMPS_PROFIL = ['etablissement', 'faculte', 'filiere', 'niveau_etude', 'domaine', 'annee_diplome', 'poste', 'experience'] as const;

/** Champs vérifiés à chaque étape (le parcours dépend du profil choisi). */
const CHAMPS_ETAPE_VOUS = ['type_profil', 'prenom', 'nom', 'sexe', 'jour', 'mois', 'annee_naissance', 'pays', 'telephone'];
const CHAMPS_ETAPE_ACCES = ['email', 'password', 'cgu'];

/**
 * Inscription d'un candidat en 3 étapes, une seule visible à la fois :
 *  1. Vous : profil (étudiant / jeune diplômé / professionnel), identité,
 *     pays et téléphone (indicatif pré-rempli selon le pays) ;
 *  2. Votre parcours : champs propres au profil choisi ;
 *  3. Vos accès : email et mot de passe.
 * "Suivant" vérifie l'étape en cours ; "Retour" ne perd rien. Si l'API refuse
 * un champ, le formulaire revient à l'étape concernée.
 * Le genre et la date de naissance ne sont jamais montrés aux entreprises.
 */
@Component({
  selector: 'app-etudiant',
  imports: [TPipe, RouterLink, ReactiveFormsModule, AuthLayout, BoutonGoogle],
  templateUrl: './etudiant.html',
  styleUrl: './etudiant.css',
})
export class Etudiant {
  private etudiantservice = inject(EtudiantService);
  /** Référencement : titre de la page, jamais dans les résultats de recherche */
  private readonly _seo = pageDeCompte('Créer mon compte candidat');
  private router = inject(Router);
  /** Page à rouvrir après la connexion (ex. l'offre où la personne voulait postuler) */
  readonly returnUrl = urlRetourSure(inject(ActivatedRoute).snapshot.queryParamMap.get('returnUrl'));
  readonly retour = this.returnUrl ? { returnUrl: this.returnUrl } : {};
  /** Offre (sur le site d'un organisme) d'où vient l'inscription : comptée dans les statistiques admin */
  readonly offreOrigine = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('origine')) || null;
  private auth = inject(AuthService);
  /** Inscription commencée avec Google : email repris de Google, pas de mot de passe à choisir */
  private readonly codeGoogle = inject(ActivatedRoute).snapshot.queryParamMap.get('google_inscription');
  readonly google = signal<InscriptionGoogle | null>(null);
  private fb = inject(FormBuilder);
  private destroyRef = inject(DestroyRef);

  readonly TYPES_PROFIL = TYPES_PROFIL;
  readonly PAYS = PAYS;
  readonly GENRES = GENRES;
  readonly MOIS = MOIS;
  readonly JOURS = Array.from({ length: 31 }, (_, i) => i + 1);
  readonly ANNEES_NAISSANCE = anneesNaissance();
  readonly AGE_MIN = AGE_MIN;
  readonly NIVEAUX_ETUDIANT = NIVEAUX_ETUDIANT;
  readonly DIPLOMES = DIPLOMES;
  readonly EXPERIENCES = EXPERIENCES;
  readonly DOMAINES = DOMAINES;
  readonly ANNEES = anneesDiplome();
  readonly ETAPES = ['Vous', 'Votre parcours', 'Vos accès'];
  readonly arguments: ArgumentAuth[] = [
    { icone: 'ri-briefcase-4-line', titre: 'Stages, emplois, alternances', texte: 'Des offres d’entreprises vérifiées, partout en Afrique.' },
    { icone: 'ri-file-list-3-line', titre: 'Un profil, un CV, c’est tout', texte: 'Enregistrez-les une fois et postulez en un clic.' },
    { icone: 'ri-shield-user-line', titre: 'Recrutement équitable', texte: 'Votre genre et votre âge ne sont jamais montrés aux entreprises.' },
  ];

  readonly etape = signal(0);
  readonly envoiEnCours = signal(false);
  readonly erreur = signal<string | null>(null);
  readonly erreurDate = signal<string | null>(null);
  showPassword = false;

  readonly formulaire = this.fb.nonNullable.group({
    type_profil: ['etudiant' as TypeProfil, Validators.required],
    // 1. Vous
    prenom: ['', [Validators.required, Validators.maxLength(100)]],
    nom: ['', [Validators.required, Validators.maxLength(100)]],
    sexe: ['', Validators.required],
    jour: ['', Validators.required],
    mois: ['', Validators.required],
    annee_naissance: ['', Validators.required],
    pays: ['', Validators.required],
    telephone: ['', [Validators.required, Validators.pattern(/^\+?[0-9 ]{8,20}$/)]],
    // 2. Parcours (activés selon le profil)
    etablissement: ['', Validators.maxLength(150)],
    faculte: ['', Validators.maxLength(150)],
    filiere: ['', Validators.maxLength(150)],
    niveau_etude: [''],
    domaine: ['', Validators.maxLength(100)],
    annee_diplome: [''],
    poste: ['', Validators.maxLength(150)],
    experience: [''],
    // 3. Accès
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    cgu: [false, Validators.requiredTrue],
  });

  readonly type = toSignal(this.formulaire.controls.type_profil.valueChanges, { initialValue: 'etudiant' as TypeProfil });
  readonly profil = computed(() => PROFILS[this.type()]);
  readonly libelleType = computed(() => TYPES_PROFIL.find((t) => t.valeur === this.type())?.libelle ?? '');
  private readonly mdp = toSignal(this.formulaire.controls.password.valueChanges, { initialValue: '' });
  readonly force = computed(() => forceMotDePasse(this.mdp()));

  /** Universités déjà saisies par d'autres membres, filtrées par pays */
  readonly suggestions = toSignal(
    this.formulaire.controls.etablissement.valueChanges.pipe(
      map((v) => v.trim()),
      debounceTime(250),
      distinctUntilChanged(),
      filter((v) => v.length >= 2),
      switchMap((q) => this.etudiantservice.suggestionsEtablissements(q, this.formulaire.controls.pays.value || null).pipe(
        map((r) => r.etablissements),
        catchError(() => of([] as string[])),
      )),
    ),
    { initialValue: [] as string[] },
  );

  constructor() {
    this.appliquerType('etudiant');
    if (this.codeGoogle) this.chargerGoogle(this.codeGoogle);
    this.formulaire.controls.type_profil.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((t) => { this.erreur.set(null); this.appliquerType(t); });

    // Indicatif pré-rempli selon le pays, tant que le numéro n'a pas été saisi
    this.formulaire.controls.pays.valueChanges
      .pipe(startWith(''), pairwise(), takeUntilDestroyed(this.destroyRef))
      .subscribe(([ancien, pays]) => {
        const tel = this.formulaire.controls.telephone;
        const valeur = tel.value.trim();
        if (!valeur || valeur === (INDICATIFS[ancien] ?? '')) tel.setValue(INDICATIFS[pays] ? INDICATIFS[pays] + ' ' : '');
      });
  }

  /** Retour de Google : prénom, nom et email pré-remplis ; email et mot de passe ne sont plus demandés. */
  private chargerGoogle(code: string): void {
    this.auth.inscriptionGoogle(code).subscribe({
      next: (g) => {
        this.google.set(g);
        this.formulaire.patchValue({ prenom: g.prenom ?? '', nom: g.nom ?? '', email: g.email });
        this.formulaire.controls.email.disable({ emitEvent: false });
        this.formulaire.controls.password.disable({ emitEvent: false });
      },
      error: () => this.router.navigate(['/connexion'], { queryParams: { google_erreur: 'expire' } }),
    });
  }

  /** Active les champs du profil choisi (obligatoires sauf exception), désactive les autres. */
  private appliquerType(type: TypeProfil): void {
    const utiles = CHAMPS_PAR_TYPE[type];
    const facultatifs = CHAMPS_FACULTATIFS[type] ?? [];
    for (const nom of CHAMPS_PROFIL) {
      const champ = this.formulaire.controls[nom];
      if (utiles.includes(nom)) {
        champ.enable({ emitEvent: false });
        if (facultatifs.includes(nom)) champ.removeValidators(Validators.required);
        else champ.addValidators(Validators.required);
      } else {
        champ.disable({ emitEvent: false });
      }
      if (nom === 'niveau_etude') champ.setValue('', { emitEvent: false }); // valeurs différentes selon le profil
      champ.markAsUntouched();
      champ.updateValueAndValidity({ emitEvent: false });
    }
  }

  invalide(nom: keyof typeof this.formulaire.controls): boolean {
    const c = this.formulaire.controls[nom];
    return c.enabled && c.touched && c.invalid;
  }

  private champsEtape(etape: number): string[] {
    return etape === 0 ? CHAMPS_ETAPE_VOUS : etape === 1 ? CHAMPS_PAR_TYPE[this.type()] : CHAMPS_ETAPE_ACCES;
  }

  private controle(nom: string): AbstractControl {
    return this.formulaire.get(nom)!;
  }

  /** Date de naissance complète, réelle et âge minimum atteint (étape 1). */
  private verifierDate(): string | null {
    const v = this.formulaire.getRawValue();
    if (!v.jour || !v.mois || !v.annee_naissance) { this.erreurDate.set('Indiquez votre date de naissance.'); return null; }
    const date = dateValide(v.jour, v.mois, v.annee_naissance);
    if (!date) { this.erreurDate.set("Cette date n'existe pas."); return null; }
    if (!ageSuffisant(date)) { this.erreurDate.set(`Vous devez avoir au moins ${AGE_MIN} ans pour vous inscrire.`); return null; }
    this.erreurDate.set(null);
    return date;
  }

  /** Vérifie l'étape affichée ; true si elle est complète. */
  private etapeValide(etape: number): boolean {
    const champs = this.champsEtape(etape).map((n) => this.controle(n));
    champs.forEach((c) => c.markAsTouched());
    const dateOk = etape !== 0 || this.verifierDate() !== null;
    return champs.every((c) => c.disabled || c.valid) && dateOk;
  }

  suivant(): void {
    this.erreur.set(null);
    if (!this.etapeValide(this.etape())) {
      this.erreur.set('Complétez les champs signalés en rouge.');
      return;
    }
    this.etape.update((e) => e + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  precedent(): void {
    this.erreur.set(null);
    this.etape.update((e) => Math.max(0, e - 1));
  }

  onsubmit(): void {
    if (this.etape() < 2) { this.suivant(); return; }
    this.erreur.set(null);
    if (!this.etapeValide(2) || this.envoiEnCours()) {
      if (!this.envoiEnCours()) this.erreur.set('Complétez les champs signalés en rouge.');
      return;
    }

    this.envoiEnCours.set(true);
    // .value : seulement les champs actifs (ceux du profil choisi)
    const { jour, mois, annee_naissance, ...reste } = this.formulaire.value;
    const valeurs: Record<string, unknown> = { ...reste, date_naissance: this.verifierDate() };
    for (const [cle, v] of Object.entries(valeurs)) {
      if (typeof v === 'string') valeurs[cle] = v.trim() === '' ? null : v.trim();
    }
    if (valeurs['annee_diplome']) valeurs['annee_diplome'] = Number(valeurs['annee_diplome']);
    if (this.offreOrigine) valeurs['offre_origine'] = this.offreOrigine;
    if (this.google()) valeurs['google_inscription'] = this.codeGoogle;

    this.etudiantservice.InscriptionEtudiant(valeurs as any).subscribe({
      next: (reponse) => {
        // Avec Google : l'adresse est déjà vérifiée, la session s'ouvre tout de suite
        if (this.google()) {
          this.auth.sessionApresInscription(reponse as TokenUser);
          this.router.navigateByUrl(reprendreRetourGoogle() ?? this.returnUrl ?? '/dashboardetudiant');
          return;
        }
        this.router.navigate(['/connexion'], { queryParams: { inscription: 'ok', email: valeurs['email'], ...this.retour } });
      },
      error: (err) => {
        this.envoiEnCours.set(false);
        // L'API renvoie { champ: ["message"] } (code 400) : retour à l'étape du champ refusé
        const corps = (err?.error ?? {}) as Record<string, unknown>;
        const champ = Object.keys(corps).find((k) => Array.isArray(corps[k]));
        this.erreur.set(champ ? (corps[champ] as string[])[0] : (corps['message'] as string) ?? "L'inscription a échoué. Réessayez.");
        if (champ) {
          const cible = champ === 'date_naissance' ? 'jour' : champ;
          const index = [0, 1, 2].find((e) => this.champsEtape(e).includes(cible));
          if (index !== undefined) this.etape.set(index);
        }
      },
    });
  }
}
