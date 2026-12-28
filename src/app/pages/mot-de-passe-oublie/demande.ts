import { TPipe } from '../../shared/preferences/traduction';
import { pageDeCompte } from '../../shared/seo';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MotDePasseService } from '../../services/Auth/mot-de-passe-service';
import { AuthLayout } from '../../shared/auth-layout/auth-layout';
import { messageErreurApi } from '../../shared/statut-candidature';
import { ARGUMENTS_REINITIALISATION } from './arguments';
import { ecrireReinitialisation, oublierReinitialisation } from './etat-reinitialisation';
import { Espace, PAGE_CONNEXION } from '../../shared/connexion';

/**
 * Mot de passe oublié — étape 1 : l'adresse email.
 * Pour ne pas révéler quelles adresses sont inscrites, la réponse est la
 * même que le compte existe ou non ("si un compte existe…").
 */
@Component({
  selector: 'app-mdp-demande',
  imports: [TPipe, ReactiveFormsModule, RouterLink, AuthLayout],
  template: `
    <app-auth-layout accroche="Pas de panique, on vous remet en selle." [arguments]="arguments">
      <span class="auth-etape">{{ 'Étape 1 sur 3' | t }}</span>
      <h2 class="auth-titre">{{ 'Mot de passe oublié ?' | t }}</h2>
      <p class="auth-sous-titre">{{ 'Saisissez l\\'adresse email de votre compte : nous vous enverrons un code à 6 chiffres pour choisir un nouveau mot de passe.' | t }}</p>

      @if (erreur()) {
      <div class="auth-alerte erreur" role="alert"><i class="ri-error-warning-line"></i><span>{{ erreur() | t }}</span></div>
      }

      <form [formGroup]="formulaire" (ngSubmit)="envoyer()" novalidate>
        <div class="auth-champ">
          <label for="email">{{ 'Adresse email' | t }}</label>
          <div class="auth-saisie" [class.invalide]="invalide()">
            <i class="ri-mail-line" aria-hidden="true"></i>
            <input id="email" type="email" formControlName="email" [placeholder]="'vous@exemple.com' | t" autocomplete="email"
              (input)="erreur.set(null)">
          </div>
          @if (invalide()) {
          <div class="auth-erreur"><i class="ri-error-warning-line"></i>
            {{ formulaire.controls.email.hasError('required') ? "L'email est obligatoire." : 'Adresse email invalide.' }}</div>
          }
        </div>

        <button type="submit" class="auth-bouton" [disabled]="enCours()">
          @if (enCours()) {
          <span class="spinner-border spinner-border-sm" aria-hidden="true"></span> {{ 'Envoi du code…' | t }}
          } @else {
          {{ 'Recevoir le code' | t }}
          }
        </button>
      </form>

      <p class="auth-mention">{{ 'Vous vous en souvenez ?' | t }} <a [routerLink]="PAGE_CONNEXION[espace]" class="auth-lien">{{ 'Retour à la connexion' | t }}</a></p>
    </app-auth-layout>
  `,
})
export class MdpDemande implements OnInit {
  private fb = inject(FormBuilder);
  /** Référencement : titre de la page, jamais dans les résultats de recherche */
  private readonly _seo = pageDeCompte('Mot de passe oublié');
  private service = inject(MotDePasseService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly arguments = ARGUMENTS_REINITIALISATION;
  readonly PAGE_CONNEXION = PAGE_CONNEXION;
  /** Portail d'où vient la demande (lien "Mot de passe oublié ?" de chaque connexion) */
  espace: Espace = 'candidat';
  readonly enCours = signal(false);
  readonly erreur = signal<string | null>(null);
  readonly formulaire = this.fb.nonNullable.group({ email: ['', [Validators.required, Validators.email]] });

  ngOnInit(): void {
    oublierReinitialisation(); // nouveau parcours
    // Email déjà saisi sur la page de connexion : on le reprend
    const espace = this.route.snapshot.queryParamMap.get('espace') as Espace | null;
    if (espace && espace in PAGE_CONNEXION) this.espace = espace;
    const email = this.route.snapshot.queryParamMap.get('email');
    if (email) this.formulaire.patchValue({ email });
  }

  invalide(): boolean {
    const c = this.formulaire.controls.email;
    return c.touched && c.invalid;
  }

  envoyer(): void {
    this.formulaire.markAllAsTouched();
    this.erreur.set(null);
    if (this.formulaire.invalid || this.enCours()) return;

    const email = this.formulaire.getRawValue().email.trim();
    this.enCours.set(true);
    this.service.demander(email).subscribe({
      next: (reponse) => {
        const maintenant = Date.now();
        ecrireReinitialisation({
          email,
          espace: this.espace,
          email_masque: reponse.email_masque,
          challenge: reponse.challenge,
          expireA: maintenant + reponse.expire_dans * 1000,
          renvoiA: maintenant + reponse.renvoi_dans * 1000,
        });
        this.router.navigate(['/mot-de-passe-oublie/code']);
      },
      error: (err) => {
        this.enCours.set(false);
        if (err.status !== 0) this.erreur.set(messageErreurApi(err, "Le code n'a pas pu être envoyé. Réessayez."));
      },
    });
  }
}
