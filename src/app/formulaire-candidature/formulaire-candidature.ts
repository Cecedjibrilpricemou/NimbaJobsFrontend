import { TPipe } from '../shared/preferences/traduction';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpEventType } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CandidatureService } from '../services/candidature/candidature-service';
import { OffreService } from '../services/offre/offre-service';
import { NotificationService } from '../services/notification/notification-service';
import { OffreModel } from '../models/offre/offre-model';
import { messageErreurApi } from '../shared/statut-candidature';
import { UserService } from '../services/user/user-service';
import { EntetePublique } from '../shared/entete-publique/entete-publique';
import { infoTypeOffre } from '../shared/type-offre';
import { erreurFichierCv, erreurFichierLettre, tailleLisible } from '../shared/fichier-cv';
import { postuleAilleurs } from '../shared/lien-candidature';
import { pourcentageEnvoi } from '../shared/envoi-fichier';

/** Contraintes alignées sur la validation de l'API (CandidatureController). */
const LETTRE_MIN = 20;
const LETTRE_MAX = 5000;

import { LieuOffrePipe } from '../shared/lieu-offre';
import { REGLE_OR, REGLE_OR_PETIT_BOULOT } from '../shared/signalement';
import { PetitBoulotService } from '../services/petit-boulot/petit-boulot-service';

/** Lot A3.3 : réponse à un petit boulot (mêmes limites que l'API) */
const MESSAGE_PB_MIN = 20;
const MESSAGE_PB_MAX = 500;
import { ParametresService } from '../services/parametres/parametres-service';

/**
 * Formulaire "Postuler à une offre" (route protégée : étudiant connecté).
 *
 * Corrections lot 3 :
 *  - plus de champs email / mot de passe : l'étudiant est déjà connecté,
 *    l'API l'identifie par son token ;
 *  - le CV est un vrai fichier PDF (avant : zone de texte) ;
 *  - affichage de l'offre visée (titre, entreprise, lieu, dates) ;
 *  - redirections corrigées ("/dashboard-etudiant" et "/acceuil" n'existaient pas) ;
 *  - retours visibles (chargement, succès, erreurs) au lieu de console.log / confirm().
 *
 * Priorité 2 :
 *  - le CV enregistré dans le profil est proposé par défaut (postuler en
 *    un clic) ; on peut aussi envoyer un autre fichier, et l'enregistrer
 *    dans son profil pour la prochaine fois ;
 *  - l'offre est lue par la route publique dédiée (plus toute la liste) ;
 *  - type d'offre affiché (stage, emploi, alternance, freelance).
 */
@Component({
  selector: 'app-formulaire-candidature',
  imports: [TPipe, ReactiveFormsModule, RouterLink, DatePipe, EntetePublique, LieuOffrePipe],
  templateUrl: './formulaire-candidature.html',
  styleUrl: './formulaire-candidature.css',
})
export class FormulaireCandidature implements OnInit {
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private candidatureService = inject(CandidatureService);
  private offreService = inject(OffreService);
  private notifications = inject(NotificationService);
  private userService = inject(UserService);
  private petitsBoulots = inject(PetitBoulotService);

  /** Formulaire ouvert depuis l'espace candidat (/dashboardetudiant/offres/:id/postuler) */
  readonly dansEspace = this.route.snapshot.data['espace'] === 'etudiant';
  readonly lienListe = this.dansEspace ? ['/dashboardetudiant/offres'] : ['/offres'];
  readonly fragmentListe: string | undefined = undefined;
  /** Début de l'adresse d'une offre (page publique, ou détail dans l'espace) */
  readonly baseOffre = this.dansEspace ? '/dashboardetudiant/offres' : '/offres';

  readonly infoTypeOffre = infoTypeOffre;
  /** Lot Confiance : règle d'or rappelée juste avant l'envoi */
  readonly REGLE_OR = REGLE_OR;
  readonly REGLE_OR_PETIT_BOULOT = REGLE_OR_PETIT_BOULOT;
  readonly MESSAGE_PB_MIN = MESSAGE_PB_MIN;
  readonly MESSAGE_PB_MAX = MESSAGE_PB_MAX;
  readonly parametres = inject(ParametresService);
  readonly tailleLisible = tailleLisible;
  readonly LETTRE_MIN = LETTRE_MIN;
  readonly LETTRE_MAX = LETTRE_MAX;

  offreId = 0;
  readonly offre = signal<OffreModel | null>(null);
  readonly chargementOffre = signal(true);
  readonly envoiEnCours = signal(false);
  /** Pourcentage envoyé (barre de progression avec bouton Annuler) */
  readonly progression = signal<number | null>(null);
  private envoi?: Subscription;
  private readonly arretEnvoi = inject(DestroyRef).onDestroy(() => this.envoi?.unsubscribe());
  /** Erreur globale (ex. déjà postulé) affichée au-dessus du bouton */
  readonly erreurEnvoi = signal<string | null>(null);
  readonly dejaPostule = signal(false);

  /** Fichier PDF choisi (hors du FormGroup : un <input type=file> n'a pas de valeur exploitable) */
  readonly fichierCv = signal<File | null>(null);
  readonly erreurCv = signal<string | null>(null);
  readonly survolDepot = signal(false);

  /** CV enregistré dans le profil, et choix de l'utiliser */
  readonly aUnCvProfil = signal(false);
  readonly utiliserCvProfil = signal(false);
  /** Lettre de motivation type enregistrée dans le profil */
  readonly aUneLettreProfil = signal(false);
  /** Enregistrer le fichier envoyé dans le profil (pour la prochaine fois) */
  readonly garderDansProfil = signal(true);

  readonly formulaire = this.fb.nonNullable.group({
    lettre_motivation: ['', [Validators.required, Validators.minLength(LETTRE_MIN), Validators.maxLength(LETTRE_MAX)]],
  });

  // ---------- Lot A3.3 : petit boulot (court message, CV facultatif) ----------
  readonly petitBoulot = computed(() => this.offre()?.type === 'petit_boulot');
  /** Le profil n'a pas de numéro : il est demandé (partagé seulement si la personne est retenue) */
  readonly telephoneRequis = signal(false);
  readonly choixCvPb = signal<'aucun' | 'profil' | 'fichier'>('aucun');
  readonly formPb = this.fb.nonNullable.group({
    message: ['', [Validators.required, Validators.minLength(MESSAGE_PB_MIN), Validators.maxLength(MESSAGE_PB_MAX)]],
    telephone: ['', [Validators.pattern(/^\+?[0-9 ]{8,20}$/)]],
  });

  ngOnInit(): void {
    this.offreId = Number(this.route.snapshot.paramMap.get('id')) || 0;

    this.offreService.getOffrePublique(this.offreId).subscribe({
      next: (offre) => {
        // Lot 2 : offre à postuler sur le site de l'organisme -> page de l'offre (bouton vers le lien)
        if (postuleAilleurs(offre)) {
          this.router.navigate([this.baseOffre, offre.id], { replaceUrl: true });
          return;
        }
        this.offre.set(offre);
        this.chargementOffre.set(false);
      },
      error: () => this.chargementOffre.set(false),
    });

    this.userService.getProfil().subscribe({
      next: (profil) => {
        this.aUnCvProfil.set(!!profil?.a_un_cv);
        this.utiliserCvProfil.set(!!profil?.a_un_cv);
        this.aUneLettreProfil.set(!!profil?.a_une_lettre);
        // Lettre enregistrée : proposée d'office, comme le CV (le candidat peut en écrire une autre)
        if (profil?.a_une_lettre && this.modeLettre() === 'ecrire' && !this.lettre.value) this.changerModeLettre('profil');
        if (!profil?.telephone) {
          this.telephoneRequis.set(true);
          this.formPb.controls.telephone.addValidators(Validators.required);
          this.formPb.controls.telephone.updateValueAndValidity();
        }
      },
      error: () => {},
    });
  }

  get lettre() {
    return this.formulaire.controls.lettre_motivation;
  }

  // ---------- Lettre : écrite, jointe en PDF, ou reprise du profil ----------
  readonly modeLettre = signal<'ecrire' | 'joindre' | 'profil'>('ecrire');
  readonly fichierLettre = signal<File | null>(null);
  readonly erreurLettre = signal<string | null>(null);

  changerModeLettre(mode: 'ecrire' | 'joindre' | 'profil'): void {
    this.modeLettre.set(mode);
    this.erreurLettre.set(null);
    // Lettre jointe : le texte n'est plus demandé
    this.lettre.setValidators(mode === 'ecrire'
      ? [Validators.required, Validators.minLength(LETTRE_MIN), Validators.maxLength(LETTRE_MAX)]
      : [Validators.maxLength(LETTRE_MAX)]);
    this.lettre.updateValueAndValidity();
  }

  choisirLettre(event: Event): void {
    const input = event.target as HTMLInputElement;
    const fichier = input.files?.[0] ?? null;
    input.value = '';
    this.erreurLettre.set(null);
    if (!fichier) return;
    const erreur = erreurFichierLettre(fichier);
    if (erreur) { this.erreurLettre.set(erreur); return; }
    this.fichierLettre.set(fichier);
  }

  // ---------- Sélection du CV (clic ou glisser-déposer) ----------
  onFichierChoisi(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.verifierFichier(input.files?.[0] ?? null);
    input.value = ''; // permet de re-sélectionner le même fichier après une erreur
  }

  onDepot(event: DragEvent): void {
    event.preventDefault();
    this.survolDepot.set(false);
    this.verifierFichier(event.dataTransfer?.files?.[0] ?? null);
  }

  onSurvol(event: DragEvent, actif: boolean): void {
    event.preventDefault();
    this.survolDepot.set(actif);
  }

  retirerFichier(): void {
    this.fichierCv.set(null);
  }

  /** Mêmes règles que l'API : PDF, 2 Mo max (vérifié aussi côté serveur). */
  private verifierFichier(fichier: File | null): void {
    this.erreurCv.set(null);
    if (!fichier) return;
    const erreur = erreurFichierCv(fichier);
    if (erreur) {
      this.erreurCv.set(erreur);
      return;
    }
    this.fichierCv.set(fichier);
  }

  // ---------- Envoi ----------
  postuler(): void {
    this.formulaire.markAllAsTouched();
    this.erreurEnvoi.set(null);
    const cvPret = this.utiliserCvProfil() || !!this.fichierCv();
    if (!cvPret) {
      this.erreurCv.set('Ajoutez votre CV au format PDF.');
    }
    const lettreJointe = this.modeLettre() === 'joindre' ? this.fichierLettre() : null;
    const lettrePrete = this.modeLettre() !== 'joindre' || !!lettreJointe;
    if (!lettrePrete) {
      this.erreurLettre.set('Joignez votre lettre de motivation au format PDF.');
    }
    if (this.formulaire.invalid || !cvPret || !lettrePrete || this.envoiEnCours()) {
      return;
    }

    // multipart/form-data : obligatoire pour envoyer un fichier
    const donnees = new FormData();
    donnees.append('offre_id', String(this.offreId));
    if (lettreJointe) donnees.append('lettre', lettreJointe);
    else if (this.modeLettre() === 'profil') donnees.append('lettre_profil', '1');
    else donnees.append('lettre_motivation', this.lettre.value.trim());
    // Sans fichier, l'API reprend le CV enregistré dans le profil
    const fichier = this.utiliserCvProfil() ? null : this.fichierCv();
    if (fichier) donnees.append('cv', fichier);

    this.envoiEnCours.set(true);
    this.progression.set(0);
    this.envoi = this.candidatureService.postuler(donnees).subscribe({
      next: (evenement) => {
        const pourcent = pourcentageEnvoi(evenement);
        if (pourcent !== null) this.progression.set(pourcent);
        if (evenement.type !== HttpEventType.Response) return;
        // Facultatif : garder ce CV dans le profil pour les prochaines candidatures
        if (fichier && this.garderDansProfil()) {
          this.userService.envoyerCvProfil(fichier).subscribe({ error: () => {} });
        }
        this.notifications.succes('Candidature envoyée ! Vous pouvez suivre son statut ici.');
        this.router.navigate(['/dashboardetudiant/candidature']);
      },
      error: (err) => {
        this.envoiEnCours.set(false);
        this.progression.set(null);
        if (err.status === 409) {
          this.dejaPostule.set(true);
        }
        this.erreurEnvoi.set(messageErreurApi(err, "L'envoi de la candidature a échoué. Réessayez."));
      },
    });
  }

  /** Lot A3.3 : répondre à un petit boulot */
  repondre(): void {
    this.formPb.markAllAsTouched();
    this.erreurEnvoi.set(null);
    const fichier = this.choixCvPb() === 'fichier' ? this.fichierCv() : null;
    if (this.choixCvPb() === 'fichier' && !fichier) {
      this.erreurCv.set('Choisissez le fichier PDF, ou envoyez votre réponse sans CV.');
    }
    if (this.formPb.invalid || (this.choixCvPb() === 'fichier' && !fichier) || this.envoiEnCours()) {
      return;
    }

    const donnees = new FormData();
    donnees.append('message', this.formPb.controls.message.value.trim());
    if (this.telephoneRequis()) donnees.append('telephone', this.formPb.controls.telephone.value.trim());
    if (this.choixCvPb() === 'profil') donnees.append('cv_profil', '1');
    if (fichier) donnees.append('cv', fichier);

    this.envoiEnCours.set(true);
    this.envoi = this.petitsBoulots.repondre(this.offreId, donnees).subscribe({
      next: (r) => {
        this.notifications.succes(r.message);
        this.router.navigate(['/dashboardetudiant/candidature']);
      },
      error: (err) => {
        this.envoiEnCours.set(false);
        if (err.status === 409) this.dejaPostule.set(true);
        this.erreurEnvoi.set(messageErreurApi(err, "L'envoi de la réponse a échoué. Réessayez."));
      },
    });
  }

  /** Arrête l'envoi en cours (connexion trop lente, mauvais fichier…) */
  annulerEnvoi(): void {
    this.envoi?.unsubscribe();
    this.envoiEnCours.set(false);
    this.progression.set(null);
  }
}
