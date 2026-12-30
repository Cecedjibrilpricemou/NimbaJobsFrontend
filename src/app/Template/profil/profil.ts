import { MonEtablissement } from '../../shared/mon-etablissement/mon-etablissement';
import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { UserService } from '../../services/user/user-service';
import { NotificationService } from '../../services/notification/notification-service';
import { enregistrerFichier } from '../../services/candidature/candidature-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { DOMAINES, TYPES_PROFIL } from '../../shared/type-offre';
import {
  AGE_MIN, anneesDiplome, CHAMPS_FACULTATIFS, CHAMPS_PAR_TYPE, DIPLOMES, EXPERIENCES, NIVEAUX_ETUDIANT, PAYS, PROFILS, TypeProfil,
} from '../../shared/profil-candidat';

const CHAMPS_PROFIL = ['etablissement', 'faculte', 'filiere', 'niveau_etude', 'domaine', 'annee_diplome', 'poste', 'experience'];
import { erreurFichierCv, erreurFichierLettre } from '../../shared/fichier-cv';

const COMPETENCES_MAX = 20;
const PRESENTATION_MAX = 1500;

import { MesDonnees } from '../../shared/mes-donnees/mes-donnees';
import { PhotoProfil } from '../../shared/photo-profil/photo-profil';
import { ExperiencesVerifiees } from '../../shared/competences/experiences-verifiees';
import { ExperiencesService, ExperienceVerifiee } from '../../services/experiences/experiences-service';

const PRESENTATION_COURTE_MAX = 300;

/**
 * Profil du candidat.
 * Lot 3 :
 *  - le téléphone accepte le format international (indicatif + numéro) ;
 *  - retours visibles : chargement, enregistrement, succès / erreur ;
 *  - les champs vides renvoyés par l'API (null) ne cassent plus le formulaire.
 *
 * Priorité 2 — profil enrichi, pour répondre à de vrais recrutements :
 *  - type de profil : étudiant, jeune diplômé ou professionnel (le parcours
 *    scolaire n'est plus obligatoire pour un professionnel) ;
 *  - ville, compétences (étiquettes), disponibilité et courte présentation,
 *    visibles par l'entreprise dans le dossier de candidature ;
 *  - CV enregistré UNE fois et réutilisé à chaque candidature.
 */
@Component({
  selector: 'app-profil',
  imports: [TPipe, ReactiveFormsModule, MesDonnees, RouterLink, ExperiencesVerifiees, MonEtablissement, PhotoProfil],
  templateUrl: './profil.html',
  styleUrl: './profil.css'
})
export class Profil implements OnInit {
  private userservice = inject(UserService);
  private notifications = inject(NotificationService);
  private fb = inject(FormBuilder);
  private experiencesService = inject(ExperiencesService);

  readonly chargement = signal(true);
  readonly enregistrement = signal(false);
  readonly TYPES_PROFIL = TYPES_PROFIL;
  readonly PRESENTATION_MAX = PRESENTATION_MAX;
  readonly PRESENTATION_COURTE_MAX = PRESENTATION_COURTE_MAX;

  readonly PAYS = PAYS;
  readonly NIVEAUX_ETUDIANT = NIVEAUX_ETUDIANT;
  readonly DIPLOMES = DIPLOMES;
  readonly EXPERIENCES = EXPERIENCES;
  readonly DOMAINES = DOMAINES;
  readonly ANNEES = anneesDiplome();
  readonly PROFILS = PROFILS;
  readonly AGE_MIN = AGE_MIN;
  /** Date de naissance la plus récente acceptée (âge minimum) */
  readonly dateMax = (() => { const d = new Date(); d.setFullYear(d.getFullYear() - AGE_MIN); return d.toISOString().slice(0, 10); })();
  readonly disponibilites = ['Immédiate', 'Sous 1 mois', 'Sous 3 mois', 'Pendant les vacances', 'Week-ends uniquement'];

  profilForm: FormGroup = this.fb.group({
    type_profil: ['etudiant'],
    nom: ['', Validators.required],
    prenom: ['', Validators.required],
    // Informations propres au type (activées selon le profil choisi)
    pays: ['', Validators.required],
    niveau_etude: [''],
    filiere: ['', Validators.maxLength(150)],
    faculte: ['', Validators.maxLength(150)],
    etablissement: ['', Validators.maxLength(150)],
    domaine: ['', Validators.maxLength(100)],
    annee_diplome: [''],
    poste: ['', Validators.maxLength(150)],
    experience: [''],
    sexe: ['', Validators.required],
    date_naissance: ['', Validators.required],
    // Même règle que l'API : chiffres et espaces, "+" optionnel, 8 à 20 caractères
    telephone: ['', [Validators.required, Validators.pattern(/^\+?[0-9 ]{8,20}$/)]],
    ville: ['', Validators.maxLength(100)],
    disponibilite: ['', Validators.maxLength(100)],
    presentation: ['', Validators.maxLength(PRESENTATION_MAX)],
    // Lot 7.1 : profil métier, sans CV
    metier: ['', Validators.maxLength(80)],
    annees_experience: [null as number | null, [Validators.min(0), Validators.max(60)]],
    quartier: ['', Validators.maxLength(100)],
    presentation_courte: ['', Validators.maxLength(PRESENTATION_COURTE_MAX)],
  });

  /** Lot 7.1 : expériences vérifiées (le candidat peut seulement les masquer) */
  readonly experiences = signal<ExperienceVerifiee[]>([]);
  readonly experienceEnCours = signal<number | null>(null);

  /** Compétences : liste d'étiquettes (hors FormGroup, plus simple à manipuler) */
  readonly competences = signal<string[]>([]);
  readonly competencesModifiees = signal(false);

  // CV enregistré
  readonly aUnCv = signal(false);
  /** Point 1 : alertes email sur les nouvelles offres */
  readonly alertesEmail = signal(true);
  readonly alertesEnCours = signal(false);
  readonly cvEnCours = signal(false);
  readonly erreurCv = signal<string | null>(null);

  // Lettre de motivation type
  readonly aUneLettre = signal(false);
  readonly lettreEnCours = signal(false);
  readonly erreurLettre = signal<string | null>(null);

  /** Type de profil : décide des champs du parcours affichés et exigés */
  readonly typeProfil = signal<TypeProfil>('etudiant');
  readonly profil = computed(() => PROFILS[this.typeProfil()]);

  ngOnInit(): void {
    this.profilForm.get('type_profil')!.valueChanges.subscribe((t) => this.appliquerType(t));

    this.userservice.getProfil().subscribe({
      next: (data) => {
        const { competences, a_un_cv, a_une_lettre, alertes_email, ...reste } = data ?? ({} as any);
        // On remplace les null par des valeurs vides pour les champs texte
        const propre = Object.fromEntries(
          Object.entries(reste).map(([cle, valeur]) => [cle, valeur ?? ''])
        );
        if (!propre['type_profil']) propre['type_profil'] = 'etudiant';
        // Valeur héritée de l'ancien formulaire (ex. "Bac") : à choisir à nouveau
        const niveaux = propre['type_profil'] === 'diplome' ? DIPLOMES : NIVEAUX_ETUDIANT.map((n) => n.valeur);
        if (!niveaux.includes(propre['niveau_etude'] as string)) propre['niveau_etude'] = '';
        this.profilForm.patchValue(propre, { emitEvent: false });
        this.appliquerType(propre['type_profil'] as TypeProfil, false);
        this.competences.set(competences ?? []);
        this.aUnCv.set(!!a_un_cv);
        this.aUneLettre.set(!!a_une_lettre);
        this.alertesEmail.set(alertes_email !== false);
        this.chargement.set(false);
      },
      error: () => this.chargement.set(false)
    });
    this.experiencesService.mes().subscribe({ next: (r) => this.experiences.set(r.experiences ?? []), error: () => {} });
  }

  basculerExperience(e: ExperienceVerifiee): void {
    this.experienceEnCours.set(e.id);
    this.experiencesService.masquer(e.id, !e.masquee).subscribe({
      next: (r) => {
        this.experienceEnCours.set(null);
        this.experiences.update((l) => l.map((x) => (x.id === e.id ? r.experience : x)));
        this.notifications.succes(r.message);
      },
      error: (err) => {
        this.experienceEnCours.set(null);
        this.notifications.erreur(messageErreurApi(err, "Le changement n'a pas pu être enregistré."));
      },
    });
  }

  /** Point 1 : enregistre tout de suite le choix des alertes email */
  changerAlertes(evenement: Event): void {
    const caseACocher = evenement.target as HTMLInputElement;
    const actif = caseACocher.checked;
    this.alertesEnCours.set(true);
    this.userservice.updateProfil({ alertes_email: actif }).subscribe({
      next: () => {
        this.alertesEmail.set(actif);
        this.alertesEnCours.set(false);
        this.notifications.succes(actif ? 'Alertes activées.' : 'Alertes désactivées.');
      },
      error: (err) => {
        caseACocher.checked = !actif;
        this.alertesEnCours.set(false);
        this.notifications.erreur(messageErreurApi(err, "Le choix n'a pas pu être enregistré."));
      },
    });
  }

  /**
   * Active les champs du type choisi (obligatoires sauf exception) et désactive
   * les autres : ils ne sont pas envoyés, l'API les vide au changement de type.
   */
  private appliquerType(type: TypeProfil, changement = true): void {
    const ancien = this.typeProfil();
    this.typeProfil.set(type);
    const utiles = CHAMPS_PAR_TYPE[type];
    const facultatifs = CHAMPS_FACULTATIFS[type] ?? [];
    for (const nom of CHAMPS_PROFIL) {
      const champ = this.profilForm.get(nom)!;
      if (utiles.includes(nom)) {
        champ.enable({ emitEvent: false });
        if (facultatifs.includes(nom)) champ.removeValidators(Validators.required);
        else champ.addValidators(Validators.required);
      } else {
        champ.disable({ emitEvent: false });
      }
      // Étudiant <-> diplômé : le niveau n'a pas les mêmes valeurs
      if (changement && nom === 'niveau_etude' && ancien !== type) champ.setValue('', { emitEvent: false });
      champ.updateValueAndValidity({ emitEvent: false });
    }
  }

  champInvalide(nom: string): boolean {
    const champ = this.profilForm.get(nom);
    return !!champ && champ.touched && champ.invalid;
  }

  // ---------- Compétences ----------
  ajouterCompetence(champ: HTMLInputElement): void {
    const valeurs = champ.value.split(',').map((v) => v.trim().slice(0, 40)).filter(Boolean);
    champ.value = '';
    if (!valeurs.length) return;
    this.competences.update((liste) => {
      const nouvelles = valeurs.filter((v) => !liste.some((x) => x.toLowerCase() === v.toLowerCase()));
      return [...liste, ...nouvelles].slice(0, COMPETENCES_MAX);
    });
    this.competencesModifiees.set(true);
  }

  /** Entrée ou virgule valident l'étiquette ; Retour arrière sur champ vide retire la dernière */
  surToucheCompetence(event: KeyboardEvent, champ: HTMLInputElement): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      this.ajouterCompetence(champ);
    } else if (event.key === 'Backspace' && !champ.value && this.competences().length) {
      this.retirerCompetence(this.competences().length - 1);
    }
  }

  retirerCompetence(index: number): void {
    this.competences.update((liste) => liste.filter((_, i) => i !== index));
    this.competencesModifiees.set(true);
  }

  get competencesPleines(): boolean {
    return this.competences().length >= COMPETENCES_MAX;
  }

  // ---------- Enregistrement ----------
  onSubmit(): void {
    this.profilForm.markAllAsTouched();
    if (this.profilForm.invalid || this.enregistrement()) {
      this.notifications.avertissement('Vérifiez les champs signalés en rouge.');
      return;
    }

    // Les champs facultatifs vides sont envoyés à null (pour pouvoir les effacer)
    // .value : seulement les champs actifs (ceux du type choisi)
    const valeurs: Record<string, unknown> = Object.fromEntries(
      Object.entries(this.profilForm.value).map(([cle, v]) => [cle, v === '' ? null : v])
    );
    if (valeurs['annee_diplome']) valeurs['annee_diplome'] = Number(valeurs['annee_diplome']);
    if (valeurs['annees_experience'] !== null && valeurs['annees_experience'] !== undefined) valeurs['annees_experience'] = Number(valeurs['annees_experience']);
    valeurs['competences'] = this.competences();

    this.enregistrement.set(true);
    this.userservice.updateProfil(valeurs as any).subscribe({
      next: () => {
        this.enregistrement.set(false);
        this.profilForm.markAsPristine();
        this.competencesModifiees.set(false);
        this.notifications.succes('Profil enregistré.');
      },
      error: (err) => {
        this.enregistrement.set(false);
        this.notifications.erreur(messageErreurApi(err, "Le profil n'a pas pu être enregistré."));
      }
    });
  }

  // ---------- CV enregistré ----------
  onCvChoisi(event: Event): void {
    const input = event.target as HTMLInputElement;
    const fichier = input.files?.[0];
    input.value = '';
    if (!fichier) return;

    const erreur = erreurFichierCv(fichier);
    this.erreurCv.set(erreur);
    if (erreur) return;

    this.cvEnCours.set(true);
    this.userservice.envoyerCvProfil(fichier).subscribe({
      next: () => {
        this.aUnCv.set(true);
        this.cvEnCours.set(false);
        this.notifications.succes('CV enregistré : il sera proposé à chaque candidature.');
      },
      error: (err) => {
        this.cvEnCours.set(false);
        this.erreurCv.set(messageErreurApi(err, "Le CV n'a pas pu être enregistré."));
      },
    });
  }

  telechargerCv(): void {
    this.userservice.telechargerCvProfil().subscribe({
      next: (blob) => enregistrerFichier(blob, 'mon-cv.pdf'),
      error: () => this.notifications.erreur('Impossible de télécharger le CV.'),
    });
  }

  supprimerCv(): void {
    this.cvEnCours.set(true);
    this.userservice.supprimerCvProfil().subscribe({
      next: () => {
        this.aUnCv.set(false);
        this.cvEnCours.set(false);
        this.notifications.info('CV retiré de votre profil. Vos candidatures déjà envoyées gardent le leur.');
      },
      error: (err) => {
        this.cvEnCours.set(false);
        this.notifications.erreur(messageErreurApi(err, 'Le CV n’a pas pu être retiré.'));
      },
    });
  }
  // ---------- Lettre de motivation type ----------
  onLettreChoisie(event: Event): void {
    const input = event.target as HTMLInputElement;
    const fichier = input.files?.[0];
    input.value = '';
    if (!fichier) return;

    const erreur = erreurFichierLettre(fichier);
    this.erreurLettre.set(erreur);
    if (erreur) return;

    this.lettreEnCours.set(true);
    this.userservice.envoyerLettreProfil(fichier).subscribe({
      next: () => {
        this.aUneLettre.set(true);
        this.lettreEnCours.set(false);
        this.notifications.succes('Lettre enregistrée : vous pourrez la joindre en un clic quand vous postulez.');
      },
      error: (err) => {
        this.lettreEnCours.set(false);
        this.erreurLettre.set(messageErreurApi(err, "La lettre n'a pas pu être enregistrée."));
      },
    });
  }

  telechargerLettre(): void {
    this.userservice.telechargerLettreProfil().subscribe({
      next: (blob) => enregistrerFichier(blob, 'ma-lettre-de-motivation.pdf'),
      error: () => this.notifications.erreur('Impossible de télécharger la lettre.'),
    });
  }

  supprimerLettre(): void {
    this.lettreEnCours.set(true);
    this.userservice.supprimerLettreProfil().subscribe({
      next: () => {
        this.aUneLettre.set(false);
        this.lettreEnCours.set(false);
        this.notifications.info('Lettre retirée de votre profil. Vos candidatures déjà envoyées gardent la leur.');
      },
      error: (err) => {
        this.lettreEnCours.set(false);
        this.notifications.erreur(messageErreurApi(err, 'La lettre n’a pas pu être retirée.'));
      },
    });
  }
}
