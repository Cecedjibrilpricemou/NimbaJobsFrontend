import { TPipe } from '../preferences/traduction';
import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../statut-candidature';

function confirmationIdentique(g: AbstractControl): ValidationErrors | null {
  return g.get('nouveau')?.value === g.get('confirmation')?.value ? null : { differents: true };
}

/**
 * Bloc "Changer mon mot de passe", partagé par les paramètres entreprise et
 * admin (lot 4). Utilise la route POST /utilisateur/changer-mot-de-passe.
 */
@Component({
  selector: 'app-mot-de-passe',
  imports: [TPipe, ReactiveFormsModule],
  template: `
    <form class="gs-carte p-3 p-md-4" [formGroup]="form" (ngSubmit)="valider()" novalidate>
      <h5 class="text-primary fw-semibold mb-1"><i class="ri-lock-password-line me-1" style="color:var(--gs-icone)"></i> {{ 'Mot de passe' | t }}</h5>
      <p class="small mb-3" style="color: var(--gs-texte-doux)">{{ '8 caractères minimum.' | t }}</p>
      <div class="row g-3">
        <div class="col-md-4">
          <label class="form-label" for="mdp-actuel">{{ 'Mot de passe actuel' | t }}</label>
          <input id="mdp-actuel" type="password" class="form-control" formControlName="actuel" autocomplete="current-password"
            [class.is-invalid]="form.get('actuel')?.touched && form.get('actuel')?.invalid">
        </div>
        <div class="col-md-4">
          <label class="form-label" for="mdp-nouveau">{{ 'Nouveau mot de passe' | t }}</label>
          <input id="mdp-nouveau" type="password" class="form-control" formControlName="nouveau" autocomplete="new-password"
            [class.is-invalid]="form.get('nouveau')?.touched && form.get('nouveau')?.invalid">
          <div class="invalid-feedback">{{ '8 caractères minimum.' | t }}</div>
        </div>
        <div class="col-md-4">
          <label class="form-label" for="mdp-confirmation">{{ 'Confirmation' | t }}</label>
          <input id="mdp-confirmation" type="password" class="form-control" formControlName="confirmation" autocomplete="new-password"
            [class.is-invalid]="form.get('confirmation')?.touched && form.hasError('differents')">
          <div class="invalid-feedback">{{ 'Les deux mots de passe sont différents.' | t }}</div>
        </div>
      </div>
      <div class="d-flex justify-content-end mt-3">
        <button type="submit" class="btn btn-outline-primary" [disabled]="enCours()">
          @if (enCours()) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span> }
          {{ 'Changer le mot de passe' | t }}
        </button>
      </div>
    </form>
  `,
})
export class MotDePasse {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private notifications = inject(NotificationService);

  readonly enCours = signal(false);
  readonly form = this.fb.nonNullable.group(
    {
      actuel: ['', Validators.required],
      nouveau: ['', [Validators.required, Validators.minLength(8)]],
      confirmation: ['', Validators.required],
    },
    { validators: confirmationIdentique }
  );

  valider(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enCours()) return;

    const { actuel, nouveau } = this.form.getRawValue();
    this.enCours.set(true);
    this.auth.changerMotDePasse({ ancien_mot_de_passe: actuel, nouveau_mot_de_passe: nouveau }).subscribe({
      next: () => {
        this.enCours.set(false);
        this.form.reset();
        this.notifications.succes('Mot de passe modifié.');
      },
      error: (err) => {
        this.enCours.set(false);
        this.notifications.erreur(messageErreurApi(err, 'Le mot de passe n’a pas pu être modifié.'));
      },
    });
  }
}
