import { TPipe } from '../../shared/preferences/traduction';
import { pageDeCompte } from '../../shared/seo';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { HttpEventType } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { KycService } from '../../services/kyc/kyc-service';
import { DOMAINES } from '../../shared/type-offre';
import { ArgumentAuth, AuthLayout, forceMotDePasse } from '../../shared/auth-layout/auth-layout';
import { FORMES_JURIDIQUES, identifiantsRequis, PIECES_KYC, piecesObligatoires, tailleLisible } from '../../models/kyc/kyc-model';
import { memoriserConnexion } from '../../shared/connexion';
import { erreurPiece, pourcentageEnvoi, reduirePhoto } from '../../shared/envoi-fichier';
import { PAYS } from '../../shared/profil-candidat';
import { AuthService } from '../../services/Auth/auth-service';
import { InscriptionGoogle } from '../../models/user/user-model';
import { BoutonGoogle } from '../../shared/google/google';

const TELEPHONE = /^\+?[0-9 ]{8,20}$/;
const IDENTIFIANT = /^[A-Za-z0-9][A-Za-z0-9./\- ]{3,58}$/;

/**
 * Inscription d'une entreprise — KYC, en quatre étapes :
 *  1. l'entreprise : forme juridique, identifiants légaux (RCCM + NIF, agrément
 *     pour une ONG, rien pour une activité informelle), siège ;
 *  2. le responsable du compte et s'il est le représentant légal (sinon un mandat est demandé) ;
 *  3. les pièces justificatives, obligatoires : les photos sont allégées avant l'envoi ;
 *  4. l'accès : email de connexion et mot de passe.
 * Ensuite : code à 6 chiffres envoyé par email (vérification de l'adresse), puis
 * le dossier part à l'équipe. L'entreprise se connecte seulement après la validation.
 */
@Component({
  selector: 'app-entreprise',
  imports: [TPipe, RouterLink, ReactiveFormsModule, AuthLayout, BoutonGoogle],
  templateUrl: './entreprise.html',
  styleUrl: './entreprise.css',
})
export class Entreprise {
  private kyc = inject(KycService);
  /** Référencement : titre de la page, jamais dans les résultats de recherche */
  private readonly _seo = pageDeCompte('Inscrire mon entreprise');
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  /** Inscription commencée avec Google : email repris de Google (déjà vérifié), pas de mot de passe */
  private readonly codeGoogle = inject(ActivatedRoute).snapshot.queryParamMap.get('google_inscription');
  readonly google = signal<InscriptionGoogle | null>(null);

  readonly SECTEURS = DOMAINES;
  readonly FORMES = FORMES_JURIDIQUES;
  readonly ETAPES = ['Entreprise', 'Responsable', 'Pièces', 'Accès'];
  readonly PIECES = PIECES_KYC;
  readonly taille = tailleLisible;
  readonly arguments: ArgumentAuth[] = [
    { icone: 'ri-team-line', titre: 'Des candidats qualifiés', texte: 'Étudiants, jeunes diplômés et professionnels, avec profil et CV.' },
    { icone: 'ri-share-line', titre: 'Des offres qui circulent', texte: 'Chaque offre a sa page, à partager sur WhatsApp et LinkedIn.' },
    { icone: 'ri-shield-check-line', titre: 'Un badge « Entreprise vérifiée »', texte: 'Nous vérifions le registre du commerce, le numéro fiscal et le responsable : les candidats vous font confiance.' },
  ];

  readonly PAYS = PAYS;
  readonly etape = signal(0);
  readonly envoiEnCours = signal(false);
  readonly erreur = signal<string | null>(null);
  showPassword = false;

  /* ---------- Pièces justificatives ---------- */
  /** Fichier prêt à envoyer par type de pièce, avec sa taille d'origine (avant allègement) */
  readonly pieces = signal<Record<string, { fichier: File; origine: number }>>({});
  /** Type de pièce en cours de préparation (allègement de la photo) */
  readonly preparation = signal<string | null>(null);
  /** Pourcentage envoyé pendant la création du compte */
  readonly progression = signal<number | null>(null);
  private envoi?: Subscription;
  private destroyRef = inject(DestroyRef);

  readonly formulaire = this.fb.nonNullable.group({
    entreprise: this.fb.nonNullable.group({
      nom_entreprise: ['', [Validators.required, Validators.maxLength(255)]],
      forme_juridique: ['', Validators.required],
      secteur_activite: ['', Validators.required],
      localisation: ['', Validators.required],
      pays: ['', Validators.required],
      adresse_siege: ['', [Validators.required, Validators.maxLength(255)]],
      contact: ['', [Validators.required, Validators.pattern(TELEPHONE)]],
      site_web: ['', Validators.pattern(/^https?:\/\/.+\..+/)],
      rccm: ['', Validators.pattern(IDENTIFIANT)],
      nif: ['', Validators.pattern(IDENTIFIANT)],
      numero_agrement: ['', Validators.pattern(IDENTIFIANT)],
    }),
    responsable: this.fb.nonNullable.group({
      resp_prenom: ['', Validators.required],
      resp_nom: ['', Validators.required],
      resp_fonction: ['', Validators.required],
      resp_email: ['', [Validators.required, Validators.email]],
      resp_telephone: ['', [Validators.required, Validators.pattern(TELEPHONE)]],
      resp_representant_legal: [true],
    }),
    acces: this.fb.nonNullable.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      cgu: [false, Validators.requiredTrue],
    }),
  });

  /** Groupes du formulaire par étape (l'étape des pièces n'en a pas) */
  private readonly groupes = [this.formulaire.controls.entreprise, this.formulaire.controls.responsable, null, this.formulaire.controls.acces];
  readonly DERNIERE = 3;

  readonly forme = toSignal(this.formulaire.controls.entreprise.controls.forme_juridique.valueChanges, { initialValue: '' });
  readonly requis = computed(() => identifiantsRequis(this.forme()));
  readonly representant = toSignal(this.formulaire.controls.responsable.controls.resp_representant_legal.valueChanges, { initialValue: true });
  private readonly mdp = toSignal(this.formulaire.controls.acces.controls.password.valueChanges, { initialValue: '' });
  readonly force = computed(() => forceMotDePasse(this.mdp()));
  /** Pièces demandées selon la forme juridique et le rôle du responsable (même règle que l'API) */
  readonly attendues = computed(() => piecesObligatoires(this.forme(), this.representant()));
  readonly facultatives = computed(() => (['ong', 'public', 'informel'].includes(this.forme()) ? [] : ['statuts']));
  readonly piecesManquantes = computed(() => this.attendues().filter((t) => !this.pieces()[t]));

  constructor() {
    this.destroyRef.onDestroy(() => this.envoi?.unsubscribe());
    if (this.codeGoogle) this.chargerGoogle(this.codeGoogle);
    // Identifiants obligatoires selon la forme juridique (RCCM + NIF, ou agrément)
    this.formulaire.controls.entreprise.controls.forme_juridique.valueChanges.subscribe((forme) => {
      const r = identifiantsRequis(forme);
      const c = this.formulaire.controls.entreprise.controls;
      ([['rccm', r.rccm], ['nif', r.nif], ['numero_agrement', r.agrement]] as const).forEach(([nom, obligatoire]) => {
        const champ = c[nom];
        if (obligatoire) champ.addValidators(Validators.required); else champ.removeValidators(Validators.required);
        if (!obligatoire && nom !== 'nif') champ.setValue('');
        champ.updateValueAndValidity({ emitEvent: false });
      });
    });
  }

  invalide(groupe: 'entreprise' | 'responsable' | 'acces', nom: string): boolean {
    const c = (this.formulaire.controls[groupe].controls as Record<string, { touched: boolean; invalid: boolean }>)[nom];
    return c.touched && c.invalid;
  }

  suivant(): void {
    const groupe = this.groupes[this.etape()];
    this.erreur.set(null);
    if (groupe) {
      groupe.markAllAsTouched();
      if (groupe.invalid) return;
    } else if (this.piecesManquantes().length || this.preparation()) {
      this.erreur.set('Joignez toutes les pièces demandées pour continuer.');
      return;
    }
    this.etape.update((e) => e + 1);
    window.scrollTo({ top: 0 });
  }

  /** Choix d'un fichier : contrôle, puis allègement de la photo dans le téléphone */
  async choisirPiece(type: string, evenement: Event): Promise<void> {
    const champ = evenement.target as HTMLInputElement;
    const fichier = champ.files?.[0];
    champ.value = ''; // permet de choisir à nouveau le même fichier
    if (!fichier) return;
    const probleme = erreurPiece(fichier);
    if (probleme) { this.erreur.set(probleme); return; }
    this.erreur.set(null);
    this.preparation.set(type);
    const pret = await reduirePhoto(fichier);
    this.pieces.update((p) => ({ ...p, [type]: { fichier: pret, origine: fichier.size } }));
    this.preparation.set(null);
  }

  /** Retour de Google : email et responsable pré-remplis ; tout le dossier reste à remplir. */
  private chargerGoogle(code: string): void {
    this.auth.inscriptionGoogle(code).subscribe({
      next: (g) => {
        this.google.set(g);
        const { acces, responsable } = this.formulaire.controls;
        acces.patchValue({ email: g.email });
        acces.controls.email.disable({ emitEvent: false });
        acces.controls.password.disable({ emitEvent: false });
        responsable.patchValue({ resp_prenom: g.prenom ?? '', resp_nom: g.nom ?? '', resp_email: g.email });
      },
      error: () => this.router.navigate(['/pro/connexion'], { queryParams: { google_erreur: 'expire' } }),
    });
  }

  retirerPiece(type: string): void {
    this.pieces.update((p) => { const copie = { ...p }; delete copie[type]; return copie; });
  }

  /** Arrête l'envoi en cours (connexion trop lente, mauvais fichier…) */
  annulerEnvoi(): void {
    this.envoi?.unsubscribe();
    this.envoiEnCours.set(false);
    this.progression.set(null);
  }

  precedent(): void {
    this.erreur.set(null);
    this.etape.update((e) => Math.max(0, e - 1));
  }

  onsubmit(): void {
    if (this.etape() < this.DERNIERE) { this.suivant(); return; }
    this.formulaire.markAllAsTouched();
    this.erreur.set(null);
    if (this.formulaire.invalid || this.envoiEnCours()) return;
    if (this.piecesManquantes().length) { this.etape.set(2); this.erreur.set('Joignez toutes les pièces demandées.'); return; }

    this.envoiEnCours.set(true);
    this.progression.set(0);
    const { entreprise, responsable, acces: saisi } = this.formulaire.getRawValue();
    // Avec Google : ni email ni mot de passe envoyés (l'API reprend l'adresse vérifiée par Google)
    const { password, ...sansMotDePasse } = saisi;
    const acces = this.google() ? { ...sansMotDePasse, google_inscription: this.codeGoogle! } : saisi;
    const vide = (v: string) => (v.trim() === '' ? null : v.trim());
    // Seules les pièces demandées pour cette forme juridique partent
    const aEnvoyer: Record<string, File> = {};
    for (const type of [...this.attendues(), ...this.facultatives()]) {
      const piece = this.pieces()[type];
      if (piece) aEnvoyer[type] = piece.fichier;
    }
    this.envoi = this.kyc.inscrire({
      ...entreprise, ...responsable, ...acces,
      site_web: vide(entreprise.site_web), rccm: vide(entreprise.rccm),
      nif: vide(entreprise.nif), numero_agrement: vide(entreprise.numero_agrement),
    }, aEnvoyer).subscribe({
      next: (evenement) => {
        const pourcent = pourcentageEnvoi(evenement);
        if (pourcent !== null) this.progression.set(pourcent);
        if (evenement.type !== HttpEventType.Response) return;
        const demande = evenement.body!;
        // Google : adresse déjà vérifiée, le dossier est parti à l'équipe
        if ((demande as { verification_entreprise?: boolean }).verification_entreprise) {
          this.router.navigate(['/pro/connexion'], { queryParams: { inscription: 'en_cours' } });
          return;
        }
        // Saisie du code reçu par email (vérification de l'adresse), puis dossier envoyé à l'équipe
        if (demande.challenge) {
          memoriserConnexion(demande, null, 'pro');
          this.router.navigate(['/verification']);
        } else {
          this.router.navigate(['/pro/connexion'], { queryParams: { email: acces.email } });
        }
      },
      error: (err) => {
        this.envoiEnCours.set(false);
        this.progression.set(null);
        const erreurs = err?.error?.errors as Record<string, string[]> | undefined;
        const champ = erreurs ? Object.keys(erreurs)[0] : null;
        this.erreur.set(champ ? erreurs![champ][0] : err?.error?.message ?? "L'inscription a échoué. Réessayez.");
        // Revient à l'étape du champ refusé (ex. RCCM déjà utilisé, pièce refusée)
        if (champ) {
          const index = champ.startsWith('documents') ? 2 : this.groupes.findIndex((g) => !!g && champ in g.controls);
          if (index >= 0) this.etape.set(index);
        }
      },
    });
  }
}
