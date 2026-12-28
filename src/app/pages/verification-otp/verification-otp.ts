import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, DestroyRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { ArgumentAuth, AuthLayout } from '../../shared/auth-layout/auth-layout';
import { SaisieCode } from '../../shared/saisie-code/saisie-code';
import { ConnexionEnAttente, ESPACE_PAR_ROLE, lireConnexion, majConnexion, oublierConnexion, PAGE_CONNEXION } from '../../shared/connexion';
import { PAGE_DOSSIER } from '../../guards/entreprise-validee.guard';
import { ConfigurationApplication, TokenUser } from '../../models/user/user-model';

/**
 * Connexion — étape 2 : saisie du code à 6 chiffres reçu par email.
 *
 *  - saisie case par case (composant partagé SaisieCode), validation dès
 *    le dernier chiffre ;
 *  - compte à rebours d'expiration (10 min) et du renvoi (60 s) ;
 *  - code faux : message avec les essais restants ; code expiré ou trop
 *    d'essais : retour à la connexion avec explication.
 *
 * Admins, application d'authentification exigée (Paramètres > Sécurité) :
 * le code vient de l'application, rien n'est envoyé par email. La première
 * fois, QR code à scanner, puis 10 codes de secours montrés une seule fois.
 * Téléphone perdu : un code de secours à la place des 6 chiffres.
 */
@Component({
  selector: 'app-verification-otp',
  imports: [TPipe, RouterLink, AuthLayout, SaisieCode],
  templateUrl: './verification-otp.html',
  styleUrl: './verification-otp.css',
})
export class VerificationOtp implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  private notifications = inject(NotificationService);
  private destroyRef = inject(DestroyRef);

  readonly PAGE_CONNEXION = PAGE_CONNEXION;
  readonly arguments: ArgumentAuth[] = [
    { icone: 'ri-shield-check-line', titre: 'Compte protégé', texte: 'Même avec votre mot de passe, personne ne peut entrer sans ce code.' },
    { icone: 'ri-time-line', titre: 'Code temporaire', texte: 'Il expire au bout de 10 minutes et ne sert qu’une seule fois.' },
    { icone: 'ri-mail-line', titre: 'Pas reçu ?', texte: 'Vérifiez vos courriers indésirables, puis demandez un nouveau code.' },
  ];
  readonly argumentsApplication: ArgumentAuth[] = [
    { icone: 'ri-shield-check-line', titre: 'Compte protégé', texte: 'Même avec votre mot de passe, personne ne peut entrer sans votre téléphone.' },
    { icone: 'ri-time-line', titre: 'Code qui change', texte: 'Un nouveau code s’affiche toutes les 30 secondes et ne sert qu’une seule fois.' },
    { icone: 'ri-key-2-line', titre: 'Téléphone perdu ?', texte: 'Un de vos codes de secours remplace le code de l’application.' },
  ];

  private readonly saisie = viewChild<SaisieCode>('saisie');
  /** Code complet saisi ('' tant qu'il manque des chiffres) */
  readonly code = signal('');
  readonly connexion = signal<ConnexionEnAttente | null>(null);
  readonly enCours = signal(false);
  readonly renvoiEnCours = signal(false);
  readonly erreur = signal<string | null>(null);
  /** Nouvelle entreprise : email confirmé, dossier transmis à l'équipe (pas encore de connexion) */
  readonly verificationEntreprise = signal<{ statut: string; message: string } | null>(null);
  readonly maintenant = signal(Date.now());

  // ---------- Application d'authentification (admins) ----------
  readonly application = computed(() => this.connexion()?.mode === 'application');
  /** QR code de la première connexion */
  readonly configuration = signal<ConfigurationApplication | null>(null);
  readonly chargementQr = signal(false);
  /** Saisie d'un code de secours à la place des 6 chiffres */
  readonly avecCodeSecours = signal(false);
  readonly codeSecours = signal('');
  /** Codes de secours reçus à l'activation : affichés avant d'entrer */
  readonly codesSecours = signal<string[] | null>(null);
  readonly codesCopies = signal(false);
  private destination: string | null = null;

  readonly secondesAvantRenvoi = computed(() => Math.max(0, Math.ceil(((this.connexion()?.renvoiA ?? 0) - this.maintenant()) / 1000)));
  readonly secondesAvantExpiration = computed(() => Math.max(0, Math.ceil(((this.connexion()?.expireA ?? 0) - this.maintenant()) / 1000)));
  readonly expire = computed(() => !!this.connexion() && this.secondesAvantExpiration() === 0);

  ngOnInit(): void {
    const connexion = lireConnexion();
    if (!connexion) {
      // Accès direct sans être passé par la connexion
      this.router.navigate([PAGE_CONNEXION.candidat]);
      return;
    }
    this.connexion.set(connexion);
    if (connexion.mode === 'application' && connexion.configuration_requise) {
      this.chargerQr(connexion.challenge);
    }

    const minuterie = setInterval(() => this.maintenant.set(Date.now()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(minuterie));
    setTimeout(() => this.saisie()?.focus());
  }

  private chargerQr(challenge: string): void {
    this.chargementQr.set(true);
    this.auth.configurerApplication(challenge).subscribe({
      next: (configuration) => {
        this.configuration.set(configuration);
        this.chargementQr.set(false);
      },
      error: (err) => {
        this.chargementQr.set(false);
        if (err?.error?.recommencer) {
          this.recommencer(err.error.error);
        } else if (err.status !== 429 && err.status !== 0) {
          this.erreur.set(err?.error?.error ?? "Le QR code n'a pas pu être affiché. Réessayez.");
        }
      },
    });
  }

  basculerCodeSecours(): void {
    this.avecCodeSecours.update((v) => !v);
    this.erreur.set(null);
    this.code.set('');
    this.codeSecours.set('');
    if (!this.avecCodeSecours()) setTimeout(() => this.saisie()?.focus());
  }

  /** Code de secours tapé (« ABCDE-FGHJK », tirets et espaces facultatifs) */
  codeSecoursValide(): boolean {
    return /^[A-Za-z0-9]{5}[ -]?[A-Za-z0-9]{5}$/.test(this.codeSecours().trim());
  }

  formatDuree(secondes: number): string {
    const m = Math.floor(secondes / 60);
    return `${m}:${String(secondes % 60).padStart(2, '0')}`;
  }

  // ---------- Vérification ----------
  valider(): void {
    const connexion = this.connexion();
    const code = this.avecCodeSecours() ? (this.codeSecoursValide() ? this.codeSecours().trim() : '') : this.code();
    if (!connexion || !code || this.enCours() || this.expire()) return;

    this.enCours.set(true);
    this.erreur.set(null);
    this.auth.verifierOtp(connexion.challenge, code).subscribe({
      next: (reponse) => {
        oublierConnexion();
        // Application configurée à l'instant : les codes de secours d'abord
        if (reponse.codes_secours?.length) {
          this.destination = this.pageApres(reponse, connexion);
          this.codesSecours.set(reponse.codes_secours);
          this.enCours.set(false);
          return;
        }
        // Inscription entreprise : le compte attend la validation de l'équipe
        if (reponse.verification_entreprise) {
          this.verificationEntreprise.set({ statut: reponse.statut_entreprise ?? 'en_cours', message: reponse.message ?? '' });
          this.enCours.set(false);
          return;
        }
        this.router.navigateByUrl(this.pageApres(reponse, connexion));
      },
      error: (err) => {
        this.enCours.set(false);
        if (err?.error?.recommencer) {
          this.recommencer(err.error.error);
          return;
        }
        if (err.status !== 429 && err.status !== 0) {
          this.erreur.set(err?.error?.error ?? err?.error?.message ?? 'Vérification impossible, réessayez.');
        }
        // Nouvelle saisie : on vide les cases et on revient à la première
        this.code.set('');
        this.saisie()?.vider();
      },
    });
  }

  /** Page d'arrivée après la connexion. */
  private pageApres(reponse: TokenUser, connexion: ConnexionEnAttente): string {
    const espace = ESPACE_PAR_ROLE[reponse.role];
    if (!espace) return '/unauthorized';
    // KYC : une entreprise pas encore validée arrive sur son dossier
    if (reponse.role === 'entreprise' && reponse.statut_entreprise !== 'valider') return PAGE_DOSSIER;
    return connexion.returnUrl ?? espace;
  }

  // ---------- Codes de secours ----------
  copierCodes(): void {
    const codes = this.codesSecours();
    if (!codes) return;
    navigator.clipboard?.writeText(codes.join('\n')).then(
      () => this.codesCopies.set(true),
      () => this.notifications.avertissement('Copie impossible : notez les codes à la main.'),
    );
  }

  telechargerCodes(): void {
    const codes = this.codesSecours();
    if (!codes) return;
    const texte = ['Codes de secours Nimba Jobs', 'Chaque code ne sert qu’une seule fois.', '', ...codes, ''].join('\n');
    const lien = document.createElement('a');
    lien.href = URL.createObjectURL(new Blob([texte], { type: 'text/plain;charset=utf-8' }));
    lien.download = 'codes-de-secours-nimba-jobs.txt';
    lien.click();
    URL.revokeObjectURL(lien.href);
  }

  continuer(): void {
    this.router.navigateByUrl(this.destination ?? '/');
  }

  renvoyer(): void {
    const connexion = this.connexion();
    if (!connexion || this.secondesAvantRenvoi() > 0 || this.renvoiEnCours()) return;

    this.renvoiEnCours.set(true);
    this.auth.renvoyerOtp(connexion.challenge).subscribe({
      next: (reponse) => {
        const maintenant = Date.now();
        const champs = { expireA: maintenant + reponse.expire_dans * 1000, renvoiA: maintenant + reponse.renvoi_dans * 1000 };
        majConnexion(champs);
        this.connexion.update((c) => (c ? { ...c, ...champs } : c));
        this.renvoiEnCours.set(false);
        this.erreur.set(null);
        this.notifications.succes(`Nouveau code envoyé à ${connexion.email_masque}.`);
        this.code.set('');
        this.saisie()?.vider();
      },
      error: (err) => {
        this.renvoiEnCours.set(false);
        if (err?.error?.recommencer) {
          this.recommencer(err.error.error);
        } else {
          this.erreur.set(err?.error?.error ?? "Le code n'a pas pu être renvoyé.");
        }
      },
    });
  }

  /** Code expiré, trop d'essais ou trop de renvois : retour à la connexion. */
  private recommencer(message?: string): void {
    const page = PAGE_CONNEXION[this.connexion()?.espace ?? 'candidat'];
    oublierConnexion();
    if (message) this.notifications.avertissement(message);
    this.router.navigate([page], { queryParams: { otp: 'recommencer' } });
  }

  changerDeCompte(): void {
    oublierConnexion();
  }
}
