import { TPipe } from '../../shared/preferences/traduction';
import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../services/Auth/auth-service';
import { LoginUser } from '../../models/user/user-model';
import { AuthLayout } from '../../shared/auth-layout/auth-layout';
import { Espace, ESPACE_PAR_ROLE, memoriserConnexion, PAGE_CONNEXION, urlRetourSure } from '../../shared/connexion';
import { PAGE_DOSSIER } from '../../guards/entreprise-validee.guard';
import { PORTAILS } from './portails';
import { pageDeCompte } from '../../shared/seo';
import { BoutonGoogle, messageErreurGoogle, reprendreRetourGoogle } from '../../shared/google/google';
import { TokenUser } from '../../models/user/user-model';

/**
 * Connexion — refonte de l'écran (mise en page partagée AuthLayout).
 *  - erreur de l'API affichée dans une alerte claire (avant : collée sous
 *    le champ email, même quand le problème venait du compte) ;
 *  - message de bienvenue après une inscription, email pré-rempli ;
 *  - "Mot de passe oublié ?" : parcours /mot-de-passe-oublie (code par email),
 *    avec l'email déjà saisi repris automatiquement ;
 *  - retrait de "Se souvenir de moi" et "Se connecter avec Google",
 *    qui n'étaient reliés à rien.
 *
 * Double authentification : un mot de passe correct ne suffit plus ;
 * l'API envoie un code à 6 chiffres par email et on passe à la page
 * /verification pour le saisir.
 *
 * Trois portails, un seul composant (donnée de route "espace") :
 *   /connexion (candidats) · /pro/connexion (entreprises) · /back-office/connexion (admin).
 * L'API refuse un compte qui ne vient pas de son portail ; un candidat ou
 * une entreprise qui se trompe de page est orienté vers la bonne.
 */
@Component({
  selector: 'app-authentification',
  imports: [TPipe, RouterLink, ReactiveFormsModule, AuthLayout, BoutonGoogle],
  templateUrl: './authentification.html',
})
export class Authentification implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  /** Page à rouvrir après la connexion, gardée aussi pendant l'inscription */
  readonly returnUrl = urlRetourSure(this.route.snapshot.queryParamMap.get('returnUrl'));
  readonly retourInscription = this.returnUrl ? { returnUrl: this.returnUrl } : {};
  private fb = inject(FormBuilder);

  /** Portail courant (candidat, pro ou admin) et ses textes */
  readonly espace: Espace = this.route.snapshot.data['espace'] ?? 'candidat';
  readonly portail = PORTAILS[this.espace];
  /** Référencement : titre de la page, jamais dans les résultats de recherche */
  private readonly _seo = pageDeCompte(({ candidat: 'Connexion candidat', pro: 'Connexion entreprise', admin: 'Connexion' } as const)[this.espace]);
  readonly PAGE_CONNEXION = PAGE_CONNEXION;
  /** Bon portail, quand le compte n'appartient pas à celui-ci */
  readonly espaceAttendu = signal<Espace | null>(null);

  /** Bandeau d'information (session expirée, inscription réussie, connexion requise) */
  readonly info = signal<string | null>(null);
  readonly erreur = signal<string | null>(null);
  readonly enCours = signal(false);
  showPassword = false;

  readonly authentification = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    if (params.get('session') === 'expiree') {
      this.info.set('Votre session a expiré. Reconnectez-vous pour continuer.');
    } else if (params.get('inscription') === 'ok') {
      this.info.set(this.returnUrl?.includes('/postuler')
        ? 'Compte créé ! Connectez-vous pour envoyer votre candidature.'
        : 'Compte créé ! Connectez-vous pour compléter votre profil.');
    } else if (params.get('inscription') === 'en_cours') {
      this.info.set('Votre compte entreprise est en cours de vérification : vous recevrez un email dès son activation.');
    } else if (params.get('mdp') === 'modifie') {
      this.info.set('Votre mot de passe a été modifié. Connectez-vous avec le nouveau.');
    } else if (params.get('otp') === 'recommencer') {
      this.info.set('Pour votre sécurité, reconnectez-vous afin de recevoir un nouveau code.');
    } else if (params.get('returnUrl')?.includes('/postuler')) {
      this.info.set('Connectez-vous avec votre compte candidat pour postuler à cette offre.');
    }
    const email = params.get('email');
    if (email) this.authentification.patchValue({ email });

    // Retour de Google : erreur à expliquer, ou code à échanger contre la session
    const erreurGoogle = messageErreurGoogle(params.get('google_erreur'));
    if (erreurGoogle) { this.info.set(null); this.erreur.set(erreurGoogle); }
    const codeGoogle = params.get('google');
    if (codeGoogle && this.espace !== 'admin') { this.connexionGoogle(codeGoogle); return; }

    // Déjà connecté (session valide) : inutile d'afficher le formulaire
    const role = this.authService.getRole();
    if (this.authService.estAuthentifie() && role && ESPACE_PAR_ROLE[role]) {
      this.router.navigateByUrl(ESPACE_PAR_ROLE[role]);
    }
  }

  /** Session ouverte par Google : mêmes contrôles et même arrivée que le code reçu par email. */
  private connexionGoogle(code: string): void {
    const retour = reprendreRetourGoogle() ?? this.returnUrl;
    this.enCours.set(true);
    this.authService.connexionGoogle(code, this.espace as 'candidat' | 'pro').subscribe({
      next: (reponse) => {
        this.enCours.set(false);
        // Entreprise pas encore validée : dossier transmis à l'équipe, pas de session
        if (reponse.verification_entreprise) { this.info.set(reponse.message ?? null); return; }
        this.router.navigateByUrl(this.pageApres(reponse, retour));
      },
      error: (err) => {
        this.enCours.set(false);
        if (err?.error?.espace_attendu) this.espaceAttendu.set(err.error.espace_attendu);
        if (['en_cours', 'a_completer', 'brouillon'].includes(err?.error?.statut_entreprise)) {
          this.info.set(err.error.error ?? err.error.message);
          return;
        }
        if (err.status !== 429 && err.status !== 0) {
          this.erreur.set(err?.error?.error ?? err?.error?.message ?? 'La connexion avec Google a échoué. Réessayez.');
        }
      },
    });
  }

  private pageApres(reponse: TokenUser, retour: string | null): string {
    const accueil = ESPACE_PAR_ROLE[reponse.role];
    if (!accueil) return '/unauthorized';
    if (reponse.role === 'entreprise' && reponse.statut_entreprise !== 'valider') return PAGE_DOSSIER;
    return retour ?? accueil;
  }

  /** Email tapé (valide) : transmis à la page "mot de passe oublié" */
  emailSaisi(): string | null {
    const c = this.authentification.controls.email;
    return c.valid ? c.value : null;
  }

  invalide(nom: 'email' | 'password'): boolean {
    const c = this.authentification.controls[nom];
    return c.touched && c.invalid;
  }

  onsubmit(): void {
    this.authentification.markAllAsTouched();
    this.erreur.set(null);
    this.info.set(null);
    this.espaceAttendu.set(null);
    if (this.authentification.invalid || this.enCours()) return;

    this.enCours.set(true);
    this.authService.loginUser({ ...this.authentification.getRawValue(), espace: this.espace } as LoginUser).subscribe({
      next: (demande) => {
        this.enCours.set(false);
        // Étape 2 : saisie du code reçu par email
        memoriserConnexion(demande, urlRetourSure(this.route.snapshot.queryParamMap.get('returnUrl')), this.espace);
        this.router.navigate(['/verification']);
      },
      error: (err) => {
        this.enCours.set(false);
        // 429 et erreurs réseau sont déjà notifiés par l'intercepteur
        // Compte d'un autre portail (candidat <-> entreprise) : lien vers le bon
        if (err?.error?.espace_attendu) this.espaceAttendu.set(err.error.espace_attendu);
        // Entreprise pas encore validée : ce n'est pas une erreur de saisie, on informe
        if (['en_cours', 'a_completer', 'brouillon'].includes(err?.error?.statut_entreprise)) {
          this.info.set(err.error.error ?? err.error.message);
          return;
        }
        if (err.status !== 429 && err.status !== 0) {
          this.erreur.set(err?.error?.error ?? err?.error?.message ?? 'Connexion impossible, veuillez réessayer.');
        }
      },
    });
  }
}
