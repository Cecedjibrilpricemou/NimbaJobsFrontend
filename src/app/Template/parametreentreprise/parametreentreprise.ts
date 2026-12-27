import { TPipe } from '../../shared/preferences/traduction';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Entrepriseservice } from '../../services/entreprise/entrepriseservice';
import { NotificationService } from '../../services/notification/notification-service';
import { MotDePasse } from '../../shared/mot-de-passe/mot-de-passe';
import { messageErreurApi } from '../../shared/statut-candidature';

/** Lien web facultatif (validé aussi par l'API : règle "url"). */
const URL_WEB = /^https?:\/\/.+/;

import { MesDonnees } from '../../shared/mes-donnees/mes-donnees';
import { AuthService } from '../../services/Auth/auth-service';
import { CompteCabinet } from '../cabinet/compte-cabinet';

/**
 * Paramètres de l'entreprise (lot 4).
 * Corrections :
 *  - TOUS les champs étaient obligatoires (Facebook, Instagram, logo,
 *    favicon...) : impossible d'enregistrer sans réseaux sociaux. Seuls le
 *    nom, le secteur et le contact le sont désormais ;
 *  - le champ "location" n'existe pas côté API (c'est "localisation") ;
 *  - l'email s'affiche en lecture seule (non modifiable ici) ;
 *  - retours visibles (avant : console.log) + changement de mot de passe.
 */
@Component({
  selector: 'app-parametreentreprise',
  standalone: true,
  imports: [TPipe, ReactiveFormsModule, MotDePasse, MesDonnees, CompteCabinet],
  templateUrl: './parametreentreprise.html',
})
export class Parametreentreprise implements OnInit {
  private fb = inject(FormBuilder);
  private entrepriseService = inject(Entrepriseservice);
  private notifications = inject(NotificationService);
  readonly auth = inject(AuthService);

  readonly chargement = signal(true);
  readonly enregistrement = signal(false);
  readonly email = signal('');

  readonly form = this.fb.group({
    nom_entreprise: ['', Validators.required],
    secteur_activite: ['', Validators.required],
    contact: ['', Validators.required],
    localisation: [''],
    description: ['', Validators.maxLength(1000)],
    facebook: ['', Validators.pattern(URL_WEB)],
    linkedin: ['', Validators.pattern(URL_WEB)],
    instagram: ['', Validators.pattern(URL_WEB)],
    logo: ['', Validators.pattern(URL_WEB)],
  });

  ngOnInit(): void {
    this.entrepriseService.getParametreEntreprise().subscribe({
      next: (data: any) => {
        // null -> '' pour les champs texte
        const propre = Object.fromEntries(Object.keys(this.form.controls).map((k) => [k, data?.[k] ?? '']));
        this.form.patchValue(propre);
        this.email.set(data?.email ?? '');
        this.chargement.set(false);
      },
      error: () => {
        this.notifications.erreur('Impossible de charger les paramètres.');
        this.chargement.set(false);
      },
    });
  }

  invalide(nom: string): boolean {
    const c = this.form.get(nom);
    return !!c && c.touched && c.invalid;
  }

  enregistrer(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enregistrement()) {
      this.notifications.avertissement('Vérifiez les champs signalés en rouge.');
      return;
    }
    // Les champs facultatifs vides sont envoyés à null (l'API les efface)
    const valeurs = Object.fromEntries(
      Object.entries(this.form.getRawValue()).map(([k, v]) => [k, (v ?? '').toString().trim() || null])
    );

    this.enregistrement.set(true);
    this.entrepriseService.updateEntreprise(valeurs as any).subscribe({
      next: () => {
        this.enregistrement.set(false);
        this.form.markAsPristine();
        this.notifications.succes('Paramètres enregistrés.');
      },
      error: (err) => {
        this.enregistrement.set(false);
        this.notifications.erreur(messageErreurApi(err, "Les paramètres n'ont pas pu être enregistrés."));
      },
    });
  }
}
