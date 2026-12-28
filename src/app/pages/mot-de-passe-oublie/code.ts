import { TPipe } from '../../shared/preferences/traduction';
import { pageDeCompte } from '../../shared/seo';
import { Component, computed, DestroyRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MotDePasseService } from '../../services/Auth/mot-de-passe-service';
import { NotificationService } from '../../services/notification/notification-service';
import { AuthLayout } from '../../shared/auth-layout/auth-layout';
import { SaisieCode } from '../../shared/saisie-code/saisie-code';
import { ARGUMENTS_REINITIALISATION } from './arguments';
import { EtatReinitialisation, lireReinitialisation, majReinitialisation, oublierReinitialisation } from './etat-reinitialisation';

/** Mot de passe oublié — étape 2 : le code à 6 chiffres reçu par email. */
@Component({
  selector: 'app-mdp-code',
  imports: [TPipe, RouterLink, AuthLayout, SaisieCode],
  template: `
    <app-auth-layout accroche="Vérifions que c'est bien vous." [arguments]="arguments">
      @if (etat(); as e) {
      <span class="auth-etape">{{ 'Étape 2 sur 3' | t }}</span>
      <div class="auth-icone" aria-hidden="true"><i class="ri-mail-send-line"></i></div>
      <h2 class="auth-titre">{{ 'Saisissez le code' | t }}</h2>
      <p class="auth-sous-titre">
        {{ 'Si un compte existe avec' | t }} <strong class="text-nowrap">{{ e.email_masque }}</strong>{{ ', un code à 6 chiffres vient d\\'y être envoyé. Pensez à regarder dans les courriers indésirables.' | t }}
      </p>

      @if (erreur()) {
      <div class="auth-alerte erreur" role="alert"><i class="ri-error-warning-line"></i><span>{{ erreur() | t }}</span></div>
      }

      <form (ngSubmit)="valider()" novalidate>
        <app-saisie-code #saisie libelle="Code de réinitialisation à 6 chiffres" [enCours]="enCours()" [desactive]="expire()"
          [erreur]="!!erreur()" (complet)="code.set($event); valider()" (saisie)="erreur.set(null); code.set('')" />

        <p class="auth-minuterie" [class.alerte]="secondesAvantExpiration() <= 60" aria-live="polite">
          @if (expire()) {
          <i class="ri-time-line"></i> {{ 'Ce code a expiré. Demandez-en un nouveau.' | t }}
          } @else {
          <i class="ri-time-line"></i> {{ 'Le code expire dans' | t }} <strong>{{ duree(secondesAvantExpiration()) }}</strong>
          }
        </p>

        <button type="submit" class="auth-bouton" [disabled]="!code() || enCours() || expire()">
          @if (enCours()) {
          <span class="spinner-border spinner-border-sm" aria-hidden="true"></span> {{ 'Vérification…' | t }}
          } @else {
          {{ 'Vérifier le code' | t }}
          }
        </button>
      </form>

      <div class="auth-renvoi">
        <span>{{ 'Rien reçu ?' | t }}</span>
        @if (secondesAvantRenvoi() > 0) {
        <span class="attente">{{ 'Nouveau code possible dans' | t }} {{ secondesAvantRenvoi() }} s</span>
        } @else {
        <button type="button" class="auth-lien-bouton" (click)="renvoyer()" [disabled]="renvoiEnCours()">{{ 'Renvoyer un code' | t }}</button>
        }
      </div>
      <p class="auth-mention">{{ 'Mauvaise adresse ?' | t }} <a routerLink="/mot-de-passe-oublie" [queryParams]="{ espace: e.espace }" class="auth-lien">{{ 'Modifier l\\'email' | t }}</a></p>
      }
    </app-auth-layout>
  `,
})
export class MdpCode implements OnInit {
  private service = inject(MotDePasseService);
  /** Référencement : titre de la page, jamais dans les résultats de recherche */
  private readonly _seo = pageDeCompte('Mot de passe oublié');
  private router = inject(Router);
  private notifications = inject(NotificationService);
  private destroyRef = inject(DestroyRef);
  private readonly saisie = viewChild<SaisieCode>('saisie');

  readonly arguments = ARGUMENTS_REINITIALISATION;
  readonly etat = signal<EtatReinitialisation | null>(null);
  readonly code = signal('');
  readonly enCours = signal(false);
  readonly renvoiEnCours = signal(false);
  readonly erreur = signal<string | null>(null);
  readonly maintenant = signal(Date.now());

  readonly secondesAvantExpiration = computed(() => Math.max(0, Math.ceil(((this.etat()?.expireA ?? 0) - this.maintenant()) / 1000)));
  readonly secondesAvantRenvoi = computed(() => Math.max(0, Math.ceil(((this.etat()?.renvoiA ?? 0) - this.maintenant()) / 1000)));
  readonly expire = computed(() => !!this.etat() && this.secondesAvantExpiration() === 0);

  ngOnInit(): void {
    const etat = lireReinitialisation();
    if (!etat) {
      this.router.navigate(['/mot-de-passe-oublie']);
      return;
    }
    this.etat.set(etat);
    const minuterie = setInterval(() => this.maintenant.set(Date.now()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(minuterie));
    setTimeout(() => this.saisie()?.focus());
  }

  duree(s: number): string {
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  valider(): void {
    const etat = this.etat();
    if (!etat || !this.code() || this.enCours() || this.expire()) return;

    this.enCours.set(true);
    this.service.verifier(etat.challenge, this.code()).subscribe({
      next: (reponse) => {
        majReinitialisation({ jeton: reponse.jeton, jetonExpireA: Date.now() + reponse.expire_dans * 1000 });
        this.router.navigate(['/mot-de-passe-oublie/nouveau']);
      },
      error: (err) => {
        this.enCours.set(false);
        if (err?.error?.recommencer) return this.recommencer(err.error.error);
        if (err.status !== 0 && err.status !== 429) this.erreur.set(err?.error?.error ?? 'Vérification impossible, réessayez.');
        this.code.set('');
        this.saisie()?.vider();
      },
    });
  }

  renvoyer(): void {
    const etat = this.etat();
    if (!etat || this.secondesAvantRenvoi() > 0 || this.renvoiEnCours()) return;

    this.renvoiEnCours.set(true);
    this.service.renvoyer(etat.challenge).subscribe({
      next: (reponse) => {
        const m = Date.now();
        const champs = { expireA: m + reponse.expire_dans * 1000, renvoiA: m + reponse.renvoi_dans * 1000 };
        majReinitialisation(champs);
        this.etat.update((e) => (e ? { ...e, ...champs } : e));
        this.renvoiEnCours.set(false);
        this.erreur.set(null);
        this.notifications.succes(`Nouveau code envoyé à ${etat.email_masque}.`);
        this.code.set('');
        this.saisie()?.vider();
      },
      error: (err) => {
        this.renvoiEnCours.set(false);
        if (err?.error?.recommencer) return this.recommencer(err.error.error);
        this.erreur.set(err?.error?.error ?? "Le code n'a pas pu être renvoyé.");
      },
    });
  }

  private recommencer(message?: string): void {
    const email = this.etat()?.email;
    oublierReinitialisation();
    if (message) this.notifications.avertissement(message);
    this.router.navigate(['/mot-de-passe-oublie'], { queryParams: { ...(email ? { email } : {}), espace: this.etat()?.espace ?? 'candidat' } });
  }
}
