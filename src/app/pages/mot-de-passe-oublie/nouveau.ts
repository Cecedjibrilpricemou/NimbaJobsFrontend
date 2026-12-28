import { TPipe } from '../../shared/preferences/traduction';
import { pageDeCompte } from '../../shared/seo';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MotDePasseService } from '../../services/Auth/mot-de-passe-service';
import { NotificationService } from '../../services/notification/notification-service';
import { AuthLayout, forceMotDePasse } from '../../shared/auth-layout/auth-layout';
import { messageErreurApi } from '../../shared/statut-candidature';
import { ARGUMENTS_REINITIALISATION } from './arguments';
import { EtatReinitialisation, lireReinitialisation, oublierReinitialisation } from './etat-reinitialisation';
import { Espace, PAGE_CONNEXION } from '../../shared/connexion';

/** Les deux saisies doivent être identiques (même règle que "confirmed" côté API). */
function confirmationIdentique(groupe: AbstractControl): ValidationErrors | null {
  const mdp = groupe.get('password')?.value;
  const conf = groupe.get('password_confirmation')?.value;
  return mdp && conf && mdp !== conf ? { differents: true } : null;
}

/** Mot de passe oublié — étape 3 : nouveau mot de passe + confirmation. */
@Component({
  selector: 'app-mdp-nouveau',
  imports: [TPipe, ReactiveFormsModule, RouterLink, AuthLayout],
  template: `
    <app-auth-layout accroche="Dernière étape : un nouveau mot de passe." [arguments]="arguments">
      <span class="auth-etape">{{ 'Étape 3 sur 3' | t }}</span>
      <h2 class="auth-titre">{{ 'Nouveau mot de passe' | t }}</h2>
      <p class="auth-sous-titre">{{ 'Choisissez un mot de passe d\\'au moins 8 caractères, différent de l\\'ancien.' | t }}</p>

      @if (erreur()) {
      <div class="auth-alerte erreur" role="alert"><i class="ri-error-warning-line"></i><span>{{ erreur() | t }}</span></div>
      }

      <form [formGroup]="formulaire" (ngSubmit)="enregistrer()" novalidate>
        <div class="auth-champ">
          <label for="nouveau">{{ 'Nouveau mot de passe' | t }}</label>
          <div class="auth-saisie" [class.invalide]="invalide('password')">
            <i class="ri-lock-2-line" aria-hidden="true"></i>
            <input id="nouveau" [type]="afficher ? 'text' : 'password'" formControlName="password"
              [placeholder]="'8 caractères minimum' | t" autocomplete="new-password" (input)="erreur.set(null)">
            <button type="button" class="auth-oeil" (click)="afficher = !afficher"
              [attr.aria-label]="afficher ? 'Masquer les mots de passe' : 'Afficher les mots de passe'">
              <i [class]="afficher ? 'ri-eye-off-line' : 'ri-eye-line'"></i>
            </button>
          </div>
          @if (force().niveau) {
          <div class="auth-force" [attr.data-niveau]="force().niveau" aria-live="polite">
            <div class="auth-force-barres" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
            <small>{{ force().libelle }}</small>
          </div>
          } @else if (invalide('password')) {
          <div class="auth-erreur"><i class="ri-error-warning-line"></i> {{ '8 caractères minimum.' | t }}</div>
          }
        </div>

        <div class="auth-champ">
          <label for="confirmation">{{ 'Confirmer le mot de passe' | t }}</label>
          <div class="auth-saisie" [class.invalide]="confirmationInvalide()">
            <i class="ri-lock-password-line" aria-hidden="true"></i>
            <input id="confirmation" [type]="afficher ? 'text' : 'password'" formControlName="password_confirmation"
              [placeholder]="'Saisissez-le une seconde fois' | t" autocomplete="new-password" (input)="erreur.set(null)">
            @if (confirmationOk()) { <i class="ri-checkbox-circle-fill confirme" [aria-label]="'Identiques' | t"></i> }
          </div>
          @if (confirmationInvalide()) {
          <div class="auth-erreur"><i class="ri-error-warning-line"></i>
            {{ formulaire.hasError('differents') ? 'Les deux mots de passe ne correspondent pas.' : 'Confirmez le mot de passe.' }}</div>
          }
        </div>

        <button type="submit" class="auth-bouton" [disabled]="enCours()">
          @if (enCours()) {
          <span class="spinner-border spinner-border-sm" aria-hidden="true"></span> {{ 'Enregistrement…' | t }}
          } @else {
          {{ 'Enregistrer et me connecter' | t }}
          }
        </button>
      </form>
      <p class="auth-mention"><a [routerLink]="PAGE_CONNEXION[espaceOrigine]" class="auth-lien" (click)="annuler()">{{ 'Annuler' | t }}</a></p>
    </app-auth-layout>
  `,
  styles: `.confirme { position: absolute; left: auto; right: .95rem; color: var(--nj-succes); font-size: 1.15rem; }`,
})
export class MdpNouveau implements OnInit {
  private fb = inject(FormBuilder);
  /** Référencement : titre de la page, jamais dans les résultats de recherche */
  private readonly _seo = pageDeCompte('Nouveau mot de passe');
  private service = inject(MotDePasseService);
  private router = inject(Router);
  private notifications = inject(NotificationService);

  readonly arguments = ARGUMENTS_REINITIALISATION;
  readonly enCours = signal(false);
  readonly erreur = signal<string | null>(null);
  afficher = false;
  private etat: EtatReinitialisation | null = null;
  readonly PAGE_CONNEXION = PAGE_CONNEXION;
  get espaceOrigine(): Espace {
    return this.etat?.espace ?? 'candidat';
  }

  readonly formulaire = this.fb.nonNullable.group(
    {
      password: ['', [Validators.required, Validators.minLength(8)]],
      password_confirmation: ['', Validators.required],
    },
    { validators: confirmationIdentique }
  );

  private readonly valeurs = toSignal(this.formulaire.valueChanges, { initialValue: this.formulaire.getRawValue() });
  readonly force = computed(() => forceMotDePasse(this.valeurs().password ?? ''));
  readonly confirmationOk = computed(() => {
    const v = this.valeurs();
    return !!v.password && v.password.length >= 8 && v.password === v.password_confirmation;
  });

  ngOnInit(): void {
    this.etat = lireReinitialisation();
    // Il faut être passé par la vérification du code, et dans le délai de 15 min
    if (!this.etat?.jeton || (this.etat.jetonExpireA ?? 0) < Date.now()) {
      oublierReinitialisation();
      this.notifications.avertissement('Recommencez la demande pour recevoir un nouveau code.');
      this.router.navigate(['/mot-de-passe-oublie']);
    }
  }

  invalide(nom: 'password'): boolean {
    const c = this.formulaire.controls[nom];
    return c.touched && c.invalid;
  }

  confirmationInvalide(): boolean {
    const c = this.formulaire.controls.password_confirmation;
    return c.touched && (c.invalid || this.formulaire.hasError('differents'));
  }

  enregistrer(): void {
    this.formulaire.markAllAsTouched();
    this.erreur.set(null);
    if (this.formulaire.invalid || this.enCours() || !this.etat?.jeton) return;

    const { password, password_confirmation } = this.formulaire.getRawValue();
    this.enCours.set(true);
    this.service.reinitialiser(this.etat.jeton, password, password_confirmation).subscribe({
      next: (reponse) => {
        oublierReinitialisation();
        // Retour vers le portail du compte (indiqué par l'API : candidat, pro ou admin)
        const page = PAGE_CONNEXION[(reponse.espace as Espace) ?? 'candidat'] ?? PAGE_CONNEXION.candidat;
        this.router.navigate([page], { queryParams: { mdp: 'modifie', email: reponse.email } });
      },
      error: (err) => {
        this.enCours.set(false);
        if (err?.error?.recommencer) {
          oublierReinitialisation();
          this.notifications.avertissement(err.error.error);
          this.router.navigate(['/mot-de-passe-oublie'], { queryParams: { email: this.etat?.email, espace: this.espaceOrigine } });
          return;
        }
        if (err.status !== 0) this.erreur.set(messageErreurApi(err, "Le mot de passe n'a pas pu être modifié."));
      },
    });
  }

  annuler(): void {
    oublierReinitialisation();
  }
}
