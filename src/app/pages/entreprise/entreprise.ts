import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { KycService } from '../../services/kyc/kyc-service';
import { DOMAINES } from '../../shared/type-offre';
import { ArgumentAuth, AuthLayout, forceMotDePasse } from '../../shared/auth-layout/auth-layout';
import { FORMES_JURIDIQUES, identifiantsRequis } from '../../models/kyc/kyc-model';
import { memoriserConnexion } from '../../shared/connexion';
import { PAGE_DOSSIER } from '../../guards/entreprise-validee.guard';
import { PAYS } from '../../shared/profil-candidat';

const TELEPHONE = /^\+?[0-9 ]{8,20}$/;
const IDENTIFIANT = /^[A-Za-z0-9][A-Za-z0-9./\- ]{3,58}$/;

/**
 * Inscription d'une entreprise — KYC, en trois étapes :
 *  1. l'entreprise : forme juridique, identifiants légaux (RCCM + NIF, ou
 *     agrément pour une ONG), siège ;
 *  2. le responsable du compte (nom, fonction, email, téléphone) et s'il est
 *     le représentant légal (sinon un mandat sera demandé) ;
 *  3. l'accès : email de connexion et mot de passe.
 * Ensuite : code à 6 chiffres envoyé par email (vérification de l'adresse),
 * puis "Mon dossier" pour déposer les pièces et soumettre la demande.
 */
@Component({
  selector: 'app-entreprise',
  imports: [TPipe, RouterLink, ReactiveFormsModule, AuthLayout],
  templateUrl: './entreprise.html',
})
export class Entreprise {
  private kyc = inject(KycService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  readonly SECTEURS = DOMAINES;
  readonly FORMES = FORMES_JURIDIQUES;
  readonly ETAPES = ['Entreprise', 'Responsable', 'Accès'];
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

  private readonly groupes = [this.formulaire.controls.entreprise, this.formulaire.controls.responsable, this.formulaire.controls.acces];

  readonly forme = toSignal(this.formulaire.controls.entreprise.controls.forme_juridique.valueChanges, { initialValue: '' });
  readonly requis = computed(() => identifiantsRequis(this.forme()));
  readonly representant = toSignal(this.formulaire.controls.responsable.controls.resp_representant_legal.valueChanges, { initialValue: true });
  private readonly mdp = toSignal(this.formulaire.controls.acces.controls.password.valueChanges, { initialValue: '' });
  readonly force = computed(() => forceMotDePasse(this.mdp()));

  constructor() {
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
    groupe.markAllAsTouched();
    this.erreur.set(null);
    if (groupe.invalid) return;
    this.etape.update((e) => e + 1);
    window.scrollTo({ top: 0 });
  }

  precedent(): void {
    this.erreur.set(null);
    this.etape.update((e) => Math.max(0, e - 1));
  }

  onsubmit(): void {
    if (this.etape() < 2) { this.suivant(); return; }
    this.formulaire.markAllAsTouched();
    this.erreur.set(null);
    if (this.formulaire.invalid || this.envoiEnCours()) return;

    this.envoiEnCours.set(true);
    const { entreprise, responsable, acces } = this.formulaire.getRawValue();
    const vide = (v: string) => (v.trim() === '' ? null : v.trim());
    this.kyc.inscrire({
      ...entreprise, ...responsable, ...acces,
      site_web: vide(entreprise.site_web), rccm: vide(entreprise.rccm),
      nif: vide(entreprise.nif), numero_agrement: vide(entreprise.numero_agrement),
    }).subscribe({
      next: (demande) => {
        // Même écran que la connexion : saisie du code, puis "Mon dossier"
        if (demande.challenge) {
          memoriserConnexion(demande, PAGE_DOSSIER, 'pro');
          this.router.navigate(['/verification']);
        } else {
          this.router.navigate(['/pro/connexion'], { queryParams: { email: acces.email } });
        }
      },
      error: (err) => {
        this.envoiEnCours.set(false);
        const erreurs = err?.error?.errors as Record<string, string[]> | undefined;
        const champ = erreurs ? Object.keys(erreurs)[0] : null;
        this.erreur.set(champ ? erreurs![champ][0] : err?.error?.message ?? "L'inscription a échoué. Réessayez.");
        // Revient à l'étape du champ refusé (ex. RCCM déjà utilisé)
        if (champ) {
          const index = this.groupes.findIndex((g) => champ in g.controls);
          if (index >= 0) this.etape.set(index);
        }
      },
    });
  }
}
