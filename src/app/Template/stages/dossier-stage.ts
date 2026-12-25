import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DossierStage as Dossier, STATUTS_STAGE, StageService } from '../../services/stage/stage-service';
import { NotificationService } from '../../services/notification/notification-service';
import { enregistrerFichier } from '../../services/candidature/candidature-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { infoTypeOffre } from '../../shared/type-offre';
import { DEVISES, libelleDevise } from '../../shared/lieu-offre';
import { AvisService, STATUTS_AVIS } from '../../services/avis/avis-service';
import { Etoiles } from '../../shared/etoiles/etoiles';
import { ChoixCompetences } from '../../shared/competences/choix-competences';
import { CompetencesConfirmees } from '../../shared/competences/competences-confirmees';

const LIBELLES_CHAMPS: Record<string, string> = {
  type_contrat: 'type de contrat', date_debut: 'date de début', date_fin: 'date de fin', lieu: 'lieu', missions: 'missions',
  tuteur_nom: 'nom du {responsable}', tuteur_email: 'email du {responsable}',
};

/**
 * Points 5 et 5 bis — dossier (candidat et entreprise, même écran), selon la nature :
 *  - stage   : convention, points d'étape commentés par le tuteur, évaluation, attestation de stage ;
 *  - emploi  : confirmation d'embauche, fin de contrat, certificat de travail ;
 *  - mission : fiche de mission, évaluation, attestation de mission.
 * Les textes viennent de l'API (d.libelles) pour rester identiques aux emails et aux PDF.
 */
@Component({
  selector: 'app-dossier-stage',
  imports: [TPipe, ReactiveFormsModule, RouterLink, DatePipe, DecimalPipe, Etoiles, ChoixCompetences, CompetencesConfirmees],
  templateUrl: './dossier-stage.html',
  styleUrl: './dossier-stage.css',
})
export class DossierStage implements OnInit {
  private route = inject(ActivatedRoute);
  private stageService = inject(StageService);
  private notifications = inject(NotificationService);
  private fb = inject(FormBuilder);
  private avisService = inject(AvisService);

  readonly statuts = STATUTS_STAGE;
  readonly infoTypeOffre = infoTypeOffre;
  readonly DEVISES = DEVISES;
  readonly libelleDevise = libelleDevise;
  readonly aujourdhui = new Date().toISOString().slice(0, 10);

  readonly chargement = signal(true);
  readonly introuvable = signal(false);
  readonly dossier = signal<Dossier | null>(null);
  readonly enCours = signal<string | null>(null); // action en cours (bouton avec indicateur)
  readonly confirmationLue = signal(false);
  readonly annulationOuverte = signal(false);
  readonly commentaires = signal<Partial<Record<number, string>>>({});

  readonly entreprise = computed(() => this.dossier()?.role === 'entreprise');
  readonly nature = computed(() => this.dossier()?.nature ?? 'stage');
  readonly L = computed(() => this.dossier()?.libelles);
  /** « Stagiaire », « Salarié(e) », « Prestataire »… (majuscule initiale) */
  readonly maj = (texte: string | undefined) => (texte ? texte.charAt(0).toUpperCase() + texte.slice(1) : '');
  readonly titreResponsable = computed(() =>
    ({ stage: "Tuteur dans l'entreprise", emploi: 'Responsable hiérarchique', mission: 'Interlocuteur côté client' })[this.nature()]);
  readonly libelleMontant = computed(() =>
    ({ stage: 'Gratification / mois', emploi: 'Salaire brut / mois', mission: 'Prix de la mission' })[this.nature()]);
  readonly libelleMissions = computed(() =>
    ({ stage: 'Missions', emploi: 'Description du poste', mission: 'Mission et livrables' })[this.nature()]);
  readonly nomStagiaire = computed(() => {
    const s = this.dossier()?.stagiaire;
    return `${s?.prenom ?? ''} ${s?.nom ?? ''}`.trim() || 'Le stagiaire';
  });
  readonly manquants = computed(() => (this.dossier()?.champs_manquants ?? [])
    .map((c) => (LIBELLES_CHAMPS[c] ?? c).replace('{responsable}', this.L()?.responsable ?? 'tuteur')));
  /** Frise : convention -> stage -> évaluation */
  readonly etapes = computed(() => {
    const st = this.dossier()?.statut;
    const pos = st === 'convention' ? 0 : st === 'en_cours' ? 1 : st === 'evalue' ? 3 : -1;
    const nature = this.nature();
    return [
      { libelle: this.L()?.document_titre ?? 'Convention', icone: 'ri-file-text-line' },
      { libelle: nature === 'stage' ? 'Stage et suivi' : nature === 'emploi' ? 'Contrat en cours' : 'Mission en cours', icone: 'ri-route-line' },
      { libelle: nature === 'emploi' ? 'Fin de contrat et certificat' : 'Évaluation et attestation', icone: 'ri-award-line' },
    ].map((e, i) => ({ ...e, etat: pos === -1 ? 'avenir' : i < pos ? 'fait' : i === pos ? 'actuel' : 'avenir' }));
  });
  readonly moyenne = computed(() => {
    const notes = Object.values(this.dossier()?.evaluation?.notes ?? {});
    return notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : null;
  });

  readonly conventionForm: FormGroup = this.fb.group({
    type_contrat: [''],
    date_debut: ['', Validators.required],
    date_fin: [''],
    lieu: ['', Validators.maxLength(150)],
    horaires: ['', Validators.maxLength(150)],
    gratification: [null as number | null, [Validators.min(0)]],
    devise: [''],
    missions: ['', [Validators.required, Validators.maxLength(3000)]],
    tuteur_nom: ['', [Validators.required, Validators.maxLength(150)]],
    tuteur_fonction: ['', Validators.maxLength(150)],
    tuteur_email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    tuteur_telephone: ['', Validators.maxLength(30)],
  });
  readonly signataire = this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(150)]);

  constructor() {
    // CDD : la date de fin devient obligatoire
    this.conventionForm.get('type_contrat')!.valueChanges.subscribe((type) => {
      const fin = this.conventionForm.get('date_fin')!;
      if (this.nature() !== 'emploi') return;
      fin.setValidators(type === 'CDD' ? [Validators.required] : []);
      fin.updateValueAndValidity({ emitEvent: false });
    });
  }
  readonly suiviForm = this.fb.nonNullable.group({
    titre: ['', [Validators.required, Validators.maxLength(100)]],
    contenu: ['', [Validators.required, Validators.maxLength(3000)]],
  });
  readonly evaluationForm: FormGroup = this.fb.group({
    date_fin_effective: ['', Validators.required],
    notes: this.fb.group({}),
    appreciation: ['', [Validators.required, Validators.maxLength(1500)]],
    recommande: [null as boolean | null, Validators.required],
  });
  readonly motif = this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(500)]);
  /** Lot 7.1 : compétences confirmées à la clôture (facultatif) */
  readonly competencesChoisies = signal<string[]>([]);

  // ----- Point 15 : avis sur l'entreprise
  readonly statutsAvis = STATUTS_AVIS;
  readonly noteAvis = signal<number | null>(null);
  readonly criteresAvis = signal<Record<string, number | null>>({});
  readonly commentaireAvis = this.fb.nonNullable.control('', [Validators.required, Validators.minLength(20), Validators.maxLength(2000)]);
  readonly avisEnvoye = signal(false); // tentative d'envoi (affiche les erreurs)
  readonly modifierAvis = signal(false);
  readonly reponseAvis = this.fb.nonNullable.control('', [Validators.required, Validators.minLength(5), Validators.maxLength(1000)]);
  readonly listeCriteresAvis = computed(() => Object.entries(this.dossier()?.criteres_avis ?? {}));
  /** Le formulaire d'avis s'affiche : aucun avis, avis refusé, ou correction demandée d'un avis en attente */
  readonly formulaireAvis = computed(() => {
    const d = this.dossier();
    if (!d?.peut_donner_avis) return false;
    return !d.avis || d.avis.statut === 'refuse' || this.modifierAvis();
  });

  private id = 0;

  ngOnInit(): void {
    this.id = Number(this.route.snapshot.paramMap.get('id'));
    this.stageService.lire(this.id).subscribe({
      next: (d) => { this.appliquer(d); this.chargement.set(false); },
      error: () => { this.introuvable.set(true); this.chargement.set(false); },
    });
  }

  libelleNote(n: number | undefined): string {
    return n ? this.dossier()?.notes[String(n)] ?? '' : '';
  }

  nombre(v: string | number | null): number {
    return Number(v ?? 0);
  }

  criteres(): [string, string][] {
    return Object.entries(this.dossier()?.criteres ?? {});
  }

  invalide(form: FormGroup, champ: string): boolean {
    const c = form.get(champ);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  // ------------------------------------------------------------ convention

  enregistrerConvention(): void {
    if (this.conventionForm.invalid) {
      this.conventionForm.markAllAsTouched();
      this.notifications.avertissement('Vérifiez les champs signalés en rouge.');
      return;
    }
    const v = this.conventionForm.getRawValue();
    const texte = (t: string | null) => (t ?? '').trim() || null;
    const montant = v.gratification === null || v.gratification === '' ? null : Number(v.gratification);
    const { type_contrat, ...reste } = v;
    this.action('convention', this.stageService.enregistrerConvention(this.id, {
      ...reste, horaires: texte(v.horaires), tuteur_fonction: texte(v.tuteur_fonction), tuteur_telephone: texte(v.tuteur_telephone),
      lieu: texte(v.lieu), date_fin: v.date_fin || null,
      gratification: montant, devise: montant ? v.devise || null : null,
      // Le type de contrat ne concerne que l'emploi
      ...(this.nature() === 'emploi' ? { type_contrat } : {}),
    }));
  }

  validerConvention(): void {
    if (this.entreprise()) {
      if (this.conventionForm.dirty) {
        this.notifications.avertissement('Enregistrez d’abord vos modifications de la convention.');
        return;
      }
      if (this.signataire.invalid) {
        this.signataire.markAsTouched();
        return;
      }
    }
    this.action('valider', this.stageService.validerConvention(this.id, this.entreprise() ? this.signataire.value.trim() : undefined));
  }

  telechargerConvention(): void {
    this.enCours.set('pdf-convention');
    this.stageService.conventionPdf(this.id).subscribe({
      next: (b) => { this.enCours.set(null); enregistrerFichier(b, `convention-de-stage-${this.id}.pdf`); },
      error: (e) => { this.enCours.set(null); this.notifications.erreur(messageErreurApi(e, 'La convention n’a pas pu être créée.')); },
    });
  }

  // ------------------------------------------------------------ suivi

  ajouterSuivi(): void {
    if (this.suiviForm.invalid) {
      this.suiviForm.markAllAsTouched();
      return;
    }
    const { titre, contenu } = this.suiviForm.getRawValue();
    this.action('suivi', this.stageService.ajouterSuivi(this.id, titre.trim(), contenu.trim()), () => this.suiviForm.reset());
  }

  saisirCommentaire(suivi: number, texte: string): void {
    this.commentaires.update((c) => ({ ...c, [suivi]: texte }));
  }

  commenter(suivi: number): void {
    const texte = (this.commentaires()[suivi] ?? '').trim();
    if (!texte) return;
    this.action(`commentaire-${suivi}`, this.stageService.commenter(this.id, suivi, texte),
      () => this.commentaires.update((c) => { const { [suivi]: _, ...reste } = c; return reste; }));
  }

  // ------------------------------------------------------------ évaluation

  evaluer(): void {
    if (this.evaluationForm.invalid) {
      this.evaluationForm.markAllAsTouched();
      this.notifications.avertissement('Notez chaque critère et écrivez une appréciation.');
      return;
    }
    const v = this.evaluationForm.getRawValue();
    // Emploi : simple fin de contrat, sans grille
    this.action('evaluation', this.stageService.evaluer(this.id, this.nature() === 'emploi'
      ? { date_fin_effective: v.date_fin_effective, competences: this.competencesChoisies() }
      : { date_fin_effective: v.date_fin_effective, notes: v.notes, appreciation: v.appreciation.trim(), recommande: !!v.recommande,
          competences: this.competencesChoisies() }));
  }

  telechargerAttestation(): void {
    this.enCours.set('pdf-attestation');
    this.stageService.attestationPdf(this.id).subscribe({
      next: (b) => { this.enCours.set(null); enregistrerFichier(b, `attestation-de-stage-${this.id}.pdf`); },
      error: (e) => { this.enCours.set(null); this.notifications.erreur(messageErreurApi(e, 'L’attestation n’a pas pu être créée.')); },
    });
  }

  lienVerification(): string {
    return `/verifier/${this.dossier()?.attestation_code ?? ''}`;
  }

  // ------------------------------------------------------------ avis (point 15)

  noterCritere(cle: string, note: number | null): void {
    this.criteresAvis.update((c) => ({ ...c, [cle]: note }));
  }

  envoyerAvis(): void {
    this.avisEnvoye.set(true);
    const criteres = this.criteresAvis();
    const complet = this.listeCriteresAvis().every(([cle]) => !!criteres[cle]);
    if (!this.noteAvis() || !complet || this.commentaireAvis.invalid) {
      this.commentaireAvis.markAsTouched();
      this.notifications.avertissement('Donnez une note globale, notez chaque critère et décrivez votre expérience (20 caractères minimum).');
      return;
    }
    this.enCours.set('avis');
    this.avisService.deposer(this.id, {
      note: this.noteAvis()!, criteres: criteres as Record<string, number>, commentaire: this.commentaireAvis.value.trim(),
    }).subscribe({
      next: (r) => { this.notifications.succes(r.message); this.modifierAvis.set(false); this.recharger(); },
      error: (e) => { this.enCours.set(null); this.notifications.erreur(messageErreurApi(e, 'Votre avis n’a pas pu être envoyé.')); },
    });
  }

  repondreAvis(): void {
    const avis = this.dossier()?.avis;
    if (!avis || this.reponseAvis.invalid) {
      this.reponseAvis.markAsTouched();
      return;
    }
    this.enCours.set('reponse-avis');
    this.avisService.repondre(avis.id, this.reponseAvis.value.trim()).subscribe({
      next: (r) => { this.notifications.succes(r.message); this.reponseAvis.reset(); this.recharger(); },
      error: (e) => { this.enCours.set(null); this.notifications.erreur(messageErreurApi(e, 'Votre réponse n’a pas pu être publiée.')); },
    });
  }

  private recharger(): void {
    this.stageService.lire(this.id).subscribe({
      next: (d) => { this.enCours.set(null); this.appliquer(d); },
      error: () => this.enCours.set(null),
    });
  }

  // ------------------------------------------------------------ annulation

  annuler(): void {
    if (this.motif.invalid) {
      this.motif.markAsTouched();
      return;
    }
    this.action('annuler', this.stageService.annuler(this.id, this.motif.value.trim()), () => this.annulationOuverte.set(false));
  }

  // ------------------------------------------------------------

  /** Exécute un appel, affiche le message de l'API et met le dossier à jour */
  private action(cle: string, appel: ReturnType<StageService['validerConvention']>, apres?: () => void): void {
    this.enCours.set(cle);
    appel.subscribe({
      next: (r) => {
        this.enCours.set(null);
        this.appliquer(r.stage);
        apres?.();
        this.notifications.succes(r.message);
      },
      error: (e) => {
        this.enCours.set(null);
        this.notifications.erreur(messageErreurApi(e, 'L’action n’a pas pu être enregistrée.'));
      },
    });
  }

  private appliquer(d: Dossier): void {
    this.dossier.set(d);
    // Avis : on reprend la saisie précédente (correction après refus)
    if (d.avis && d.role === 'etudiant') {
      this.noteAvis.set(d.avis.note);
      this.criteresAvis.set({ ...d.avis.criteres });
      this.commentaireAvis.setValue(d.avis.commentaire);
    }
    const c = d.convention;
    this.conventionForm.reset({
      ...c,
      horaires: c.horaires ?? '', tuteur_fonction: c.tuteur_fonction ?? '', tuteur_telephone: c.tuteur_telephone ?? '',
      tuteur_nom: c.tuteur_nom ?? '', tuteur_email: c.tuteur_email ?? '', lieu: c.lieu ?? '', missions: c.missions ?? '',
      gratification: c.gratification === null ? null : Number(c.gratification), devise: c.devise ?? '',
      type_contrat: c.type_contrat ?? '', date_fin: c.date_fin ?? '',
    });
    // Champs obligatoires selon la nature (comme l'API)
    const requis = (champ: string, oui: boolean) => {
      const c = this.conventionForm.get(champ)!;
      c.setValidators(oui ? [Validators.required, Validators.maxLength(150)] : [Validators.maxLength(150)]);
      c.updateValueAndValidity({ emitEvent: false });
    };
    requis('type_contrat', d.nature === 'emploi');
    requis('lieu', d.nature !== 'mission');
    requis('date_fin', d.nature !== 'emploi' || this.conventionForm.get('type_contrat')!.value === 'CDD');
    if (d.role === 'entreprise' && d.statut === 'convention') this.conventionForm.enable();
    else this.conventionForm.disable();

    // Grille d'évaluation : un contrôle par critère ; fin réelle proposée = fin prévue (ou aujourd'hui si plus tôt)
    const notes = this.evaluationForm.get('notes') as FormGroup;
    for (const cle of Object.keys(d.criteres)) {
      if (!notes.contains(cle)) notes.addControl(cle, this.fb.control<number | null>(null, Validators.required));
    }
    // Emploi : pas de grille ni d'appréciation, seulement la date de fin du contrat
    for (const champ of ['appreciation', 'recommande']) {
      const c = this.evaluationForm.get(champ)!;
      if (d.nature === 'emploi') c.disable(); else c.enable();
    }
    if (!this.evaluationForm.get('date_fin_effective')!.value) {
      const fin = d.convention.date_fin ?? this.aujourdhui;
      this.evaluationForm.patchValue({ date_fin_effective: fin < this.aujourdhui ? fin : this.aujourdhui });
    }
  }
}
