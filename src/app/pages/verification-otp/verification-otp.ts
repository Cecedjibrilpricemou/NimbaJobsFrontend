import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, DestroyRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { ArgumentAuth, AuthLayout } from '../../shared/auth-layout/auth-layout';
import { SaisieCode } from '../../shared/saisie-code/saisie-code';
import { ConnexionEnAttente, ESPACE_PAR_ROLE, lireConnexion, majConnexion, oublierConnexion, PAGE_CONNEXION } from '../../shared/connexion';
import { PAGE_DOSSIER } from '../../guards/entreprise-validee.guard';

/**
 * Connexion — étape 2 : saisie du code à 6 chiffres reçu par email.
 *
 *  - saisie case par case (composant partagé SaisieCode), validation dès
 *    le dernier chiffre ;
 *  - compte à rebours d'expiration (10 min) et du renvoi (60 s) ;
 *  - code faux : message avec les essais restants ; code expiré ou trop
 *    d'essais : retour à la connexion avec explication.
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

  private readonly saisie = viewChild.required<SaisieCode>('saisie');
  /** Code complet saisi ('' tant qu'il manque des chiffres) */
  readonly code = signal('');
  readonly connexion = signal<ConnexionEnAttente | null>(null);
  readonly enCours = signal(false);
  readonly renvoiEnCours = signal(false);
  readonly erreur = signal<string | null>(null);
  /** Nouvelle entreprise : email confirmé, dossier transmis à l'équipe (pas encore de connexion) */
  readonly verificationEntreprise = signal<{ statut: string; message: string } | null>(null);
  readonly maintenant = signal(Date.now());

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

    const minuterie = setInterval(() => this.maintenant.set(Date.now()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(minuterie));
    setTimeout(() => this.saisie().focus());
  }

  formatDuree(secondes: number): string {
    const m = Math.floor(secondes / 60);
    return `${m}:${String(secondes % 60).padStart(2, '0')}`;
  }

  // ---------- Vérification ----------
  valider(): void {
    const connexion = this.connexion();
    if (!connexion || !this.code() || this.enCours() || this.expire()) return;

    this.enCours.set(true);
    this.erreur.set(null);
    this.auth.verifierOtp(connexion.challenge, this.code()).subscribe({
      next: (reponse) => {
        oublierConnexion();
        // Inscription entreprise : le compte attend la validation de l'équipe
        if (reponse.verification_entreprise) {
          this.verificationEntreprise.set({ statut: reponse.statut_entreprise ?? 'en_cours', message: reponse.message ?? '' });
          this.enCours.set(false);
          return;
        }
        const espace = ESPACE_PAR_ROLE[reponse.role];
        if (!espace) {
          this.router.navigate(['/unauthorized']);
          return;
        }
        // KYC : une entreprise pas encore validée arrive sur son dossier
        if (reponse.role === 'entreprise' && reponse.statut_entreprise !== 'valider') {
          this.router.navigateByUrl(PAGE_DOSSIER);
          return;
        }
        this.router.navigateByUrl(connexion.returnUrl ?? espace);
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
        this.saisie().vider();
      },
    });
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
        this.saisie().vider();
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
