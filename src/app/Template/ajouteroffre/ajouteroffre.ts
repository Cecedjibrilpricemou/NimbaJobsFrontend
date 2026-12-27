import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, ElementRef, inject, OnInit, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { OffreService } from '../../services/offre/offre-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { COUVERTURES, DOMAINES, EXPERIENCES, NIVEAUX, TYPES_OFFRE } from '../../shared/type-offre';
import { MOTIF_LIEN_HTTPS } from '../../shared/lien-candidature';

/** La date de fin ne peut pas précéder la date de début (même règle que l'API). */
function datesCoherentes(groupe: AbstractControl): ValidationErrors | null {
  const debut = groupe.get('date_debut')?.value;
  const fin = groupe.get('date_fin')?.value;
  return debut && fin && fin < debut ? { datesIncoherentes: true } : null;
}

/** Lot 2 premium : la date limite de candidature ne peut pas dépasser la date de fin (même règle que l'API). */
function limiteCoherente(groupe: AbstractControl): ValidationErrors | null {
  if (groupe.get('type')?.value === 'bourse') return null;
  const limite = groupe.get('date_limite_candidature')?.value;
  const fin = groupe.get('date_fin')?.value;
  return limite && fin && limite > fin ? { limiteApresFin: true } : null;
}

/** Lot Confiance : le haut de la fourchette ne peut pas être inférieur au bas (même règle que l'API). */
function fourchetteCoherente(groupe: AbstractControl): ValidationErrors | null {
  if (groupe.get('remuneration')?.value !== 'montant') return null;
  const min = groupe.get('salaire')?.value;
  const max = groupe.get('salaire_max')?.value;
  return min !== null && min !== '' && max !== null && max !== '' && Number(max) < Number(min) ? { fourchetteInversee: true } : null;
}

import { DEVISE_PAR_PAYS, DEVISES, libelleDevise, MODES_TRAVAIL, PERIODES_SALAIRE } from '../../shared/lieu-offre';
import { PAYS } from '../../shared/profil-candidat';
import { GroupePays, PAYS_DU_MONDE } from '../../shared/pays-du-monde';
import { ChoixPays } from '../../shared/choix-pays/choix-pays';
import { AuthService } from '../../services/Auth/auth-service';
import { CabinetService, Mandat } from '../../services/cabinet/cabinet-service';

/**
 * Formulaire d'offre — PUBLICATION et MODIFICATION (lot 4).
 *  - /entreprisedashboard/ajoutoffre          -> nouvelle offre
 *  - /entreprisedashboard/modification/:id    -> modification
 * Remplace deux écrans quasi identiques (ajouteroffre + modification-offre).
 *
 * Lot 2 : le même formulaire sert à l'admin (/admin/publier-offre,
 * /admin/offre/modifier/:id) pour publier au nom d'un organisme sans compte ;
 * le recruteur choisit comment les candidats postulent (sur Nimba Jobs ou
 * via un lien https vers la page de candidature de l'organisme).
 *
 * Corrections : salaire facultatif (il était obligatoire alors que l'API
 * l'accepte vide), contrôle date de fin >= date de début, message de
 * longueur cohérent avec la règle, redirection après enregistrement,
 * notifications du thème au lieu de la librairie toastify chargée par CDN.
 */
@Component({
  selector: 'app-ajouteroffre',
  imports: [TPipe, ReactiveFormsModule, RouterLink, ChoixPays],
  templateUrl: './ajouteroffre.html',
})
export class Ajouteroffre implements OnInit {
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private offreservice = inject(OffreService);
  private notifications = inject(NotificationService);
  private hote = inject(ElementRef<HTMLElement>);
  private auth = inject(AuthService);
  private cabinet = inject(CabinetService);

  readonly DESCRIPTION_MIN = 30;
  // Priorité 2 : type d'offre, domaine et niveau requis
  readonly TYPES_OFFRE = TYPES_OFFRE;
  readonly DOMAINES = DOMAINES;
  readonly NIVEAUX = NIVEAUX;
  readonly EXPERIENCES = EXPERIENCES;
  /** Lot 3 : ce que couvre une bourse (cases à cocher, hors du FormGroup) */
  readonly COUVERTURES = COUVERTURES;
  readonly couverture = signal<string[]>([]);
  // Offres panafricaines : pays, mode de travail, devise
  /** Pays proposés : l'Afrique pour un emploi ou un stage, le monde entier pour une bourse */
  readonly PAYS_AFRIQUE: readonly GroupePays[] = [{ continent: 'Afrique', pays: PAYS }];
  readonly PAYS_DU_MONDE = PAYS_DU_MONDE;
  readonly MODES_TRAVAIL = MODES_TRAVAIL;
  readonly DEVISES = DEVISES;
  readonly libelleDevise = libelleDevise;
  readonly PERIODES_SALAIRE = PERIODES_SALAIRE;
  /** id de l'offre modifiée (null = création) */
  offreId: number | null = null;
  readonly chargement = signal(false);
  readonly enregistrement = signal(false);
  /** Lot 3.1 premium : limite des 3 offres gratuites atteinte, ou crédit à confirmer */
  readonly blocage = signal<{ code: 'limite_offres' | 'credit_a_confirmer'; message: string } | null>(null);
  /** Formulaire ouvert depuis l'espace admin */
  readonly espaceAdmin = this.route.snapshot.data['espace'] === 'admin';
  /** Offre d'un organisme sans compte (admin) : nom et lien obligatoires */
  readonly pourOrganisme = signal(this.espaceAdmin);
  /** Retour à la liste des offres de l'espace courant */
  readonly listeOffres = this.espaceAdmin ? '/admin/offre' : '/entreprisedashboard/offre';

  readonly anonymeVerrouille = signal(false);

  /** Lot C2 : offre d'un cabinet rattachée au mandat d'un client (client confidentiel possible) */
  readonly pourCabinet = signal(false);
  private readonly tousMandats = signal<Mandat[]>([]);
  readonly mandatId = signal<number | null>(null);
  /** Mandats en cours, plus celui déjà rattaché à l'offre (même clôturé) */
  readonly mandats = computed(() => this.tousMandats().filter((m) => m.statut === 'ouvert' || m.statut === 'suspendu' || m.id === this.mandatId()));
  readonly clientConfidentiel = signal(false);
  /** Ouvert depuis la fiche d'un mandat : retour à cette fiche après publication */
  private mandatOrigine: number | null = null;

  readonly formajoutoffre = this.fb.group(
    {
      type: ['stage', Validators.required],
      titre: ['', [Validators.required, Validators.maxLength(255)]],
      domaine: ['', Validators.maxLength(100)],
      niveau_requis: ['', Validators.maxLength(60)],
      experience: [''],
      pays: ['', Validators.required],
      mode_travail: ['sur_site', Validators.required],
      location: ['', Validators.required], // facultatif en télétravail
      devise: ['GNF'],
      duree: ['', [Validators.required, Validators.maxLength(10)]],
      /** Lot Confiance : montant (ou fourchette), à négocier, ou non rémunéré (stage) */
      remuneration: ['' as '' | 'montant' | 'a_negocier' | 'non_remunere', Validators.required],
      salaire: [null as number | null, [Validators.min(0)]],
      salaire_max: [null as number | null, [Validators.min(0)]],
      salaire_periode: ['mois'],
      date_debut: ['', Validators.required],
      date_fin: ['', Validators.required],
      /** Lot 2 premium : facultative ; à défaut, la date de début */
      date_limite_candidature: [''],
      description: ['', [Validators.required, Validators.minLength(this.DESCRIPTION_MIN)]],
      organisme: ['', Validators.maxLength(150)],
      /** nimba = postuler sur la plateforme ; lien = sur le site de l'organisme */
      mode_candidature: ['nimba' as 'nimba' | 'lien'],
      lien_candidature: ['', [Validators.maxLength(500), Validators.pattern(MOTIF_LIEN_HTTPS)]],
      /** Lot 6.1 : identité des candidats cachée jusqu'à l'entretien */
      cv_anonyme: [false],
    },
    { validators: [datesCoherentes, fourchetteCoherente, limiteCoherente] }
  );

  /** Un stage parle de "gratification", les autres offres de "salaire". */
  get libelleRemuneration(): string {
    return this.formajoutoffre.value.type === 'stage' ? 'Gratification' : 'Salaire';
  }

  /** Choix proposés : « Non rémunéré » seulement pour un stage */
  get choixRemuneration(): { valeur: 'montant' | 'a_negocier' | 'non_remunere'; libelle: string; icone: string }[] {
    const choix: { valeur: 'montant' | 'a_negocier' | 'non_remunere'; libelle: string; icone: string }[] = [
      { valeur: 'montant', libelle: 'Montant ou fourchette', icone: 'ri-money-dollar-circle-line' },
      { valeur: 'a_negocier', libelle: 'À négocier', icone: 'ri-discuss-line' },
    ];
    if (this.formajoutoffre.value.type === 'stage') choix.push({ valeur: 'non_remunere', libelle: 'Non rémunéré', icone: 'ri-hand-heart-line' });
    return choix;
  }

  get parMontant(): boolean {
    return this.formajoutoffre.value.remuneration === 'montant';
  }

  /** Montant obligatoire quand « Montant ou fourchette » est choisi ; rien à choisir pour une bourse */
  private majReglesRemuneration(): void {
    const { remuneration, salaire, type } = this.formajoutoffre.controls;
    if (type.value === 'bourse') remuneration.removeValidators(Validators.required);
    else remuneration.addValidators(Validators.required);
    if (type.value !== 'stage' && remuneration.value === 'non_remunere') remuneration.setValue('', { emitEvent: false });
    // Le montant n'est demandé que s'il est affiché (pas pour une bourse)
    if (type.value !== 'bourse' && remuneration.value === 'montant') salaire.addValidators(Validators.required);
    else salaire.removeValidators(Validators.required);
    remuneration.updateValueAndValidity({ emitEvent: false });
    salaire.updateValueAndValidity({ emitEvent: false });
  }

  /** En télétravail, la ville n'est pas obligatoire */
  get teletravail(): boolean {
    return this.formajoutoffre.value.mode_travail === 'teletravail';
  }

  /** Lot 3 : bourse d'études (pays d'études, date limite, couverture ; ni mode de travail ni rémunération) */
  get bourse(): boolean {
    return this.formajoutoffre.value.type === 'bourse';
  }

  basculerCouverture(valeur: string): void {
    this.couverture.update((liste) => (liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur]));
  }

  /** Ville obligatoire, sauf en télétravail et pour une bourse */
  private majReglesLieu(): void {
    const { location, mode_travail, type } = this.formajoutoffre.controls;
    if (type.value === 'bourse' || mode_travail.value === 'teletravail') location.removeValidators(Validators.required);
    else location.addValidators(Validators.required);
    location.updateValueAndValidity({ emitEvent: false });
  }

  get modeEdition(): boolean {
    return this.offreId !== null;
  }

  /** Les candidats postulent via un lien externe */
  get parLien(): boolean {
    // Valeur du champ lui-même : celle du formulaire n'est pas encore à jour pendant valueChanges
    return this.pourOrganisme() || this.formajoutoffre.controls.mode_candidature.value === 'lien';
  }

  /** Organisme et lien obligatoires selon le cas (même règle que l'API) */
  private majReglesCandidature(): void {
    const { organisme, lien_candidature } = this.formajoutoffre.controls;
    if (this.pourOrganisme()) organisme.addValidators(Validators.required);
    else organisme.removeValidators(Validators.required);
    // Le lien n'est contrôlé que s'il est demandé : un lien commencé puis abandonné ne bloque pas la publication
    lien_candidature.setValidators(this.parLien
      ? [Validators.required, Validators.maxLength(500), Validators.pattern(MOTIF_LIEN_HTTPS)]
      : []);
    organisme.updateValueAndValidity({ emitEvent: false });
    lien_candidature.updateValueAndValidity({ emitEvent: false });
  }

  constructor() {
    // Ville obligatoire sauf en télétravail et pour une bourse
    this.formajoutoffre.controls.mode_travail.valueChanges.subscribe(() => this.majReglesLieu());
    this.formajoutoffre.controls.type.valueChanges.subscribe((type) => {
      this.majReglesLieu();
      this.majReglesRemuneration();
      // Une bourse au Canada devenue offre d'emploi : le pays est à choisir en Afrique
      const pays = this.formajoutoffre.controls.pays;
      if (type !== 'bourse' && pays.value && !PAYS.includes(pays.value)) pays.setValue('');
    });
    this.formajoutoffre.controls.mode_candidature.valueChanges.subscribe(() => this.majReglesCandidature());
    this.majReglesCandidature();
    this.formajoutoffre.controls.remuneration.valueChanges.subscribe(() => this.majReglesRemuneration());
    this.majReglesRemuneration();
    // Devise proposée selon le pays (modifiable)
    this.formajoutoffre.controls.pays.valueChanges.subscribe((pays) => {
      const devise = DEVISE_PAR_PAYS[pays ?? ''];
      if (devise) this.formajoutoffre.controls.devise.setValue(devise);
    });
  }

  ngOnInit(): void {
    this.chargerMandats();
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;

    this.offreId = Number(id);
    this.chargement.set(true);
    this.offreservice.getOffreById(this.offreId).subscribe({
      next: (offre) => {
        this.formajoutoffre.patchValue({
          ...offre,
          salaire: offre.salaire !== null && offre.salaire !== undefined ? Number(offre.salaire) : null,
          salaire_max: offre.salaire_max !== null && offre.salaire_max !== undefined ? Number(offre.salaire_max) : null,
          salaire_periode: offre.salaire_periode ?? 'mois',
          // Ancienne offre sans choix : « montant » si un salaire était indiqué, sinon à préciser
          remuneration: offre.remuneration ?? (offre.salaire !== null && offre.salaire !== undefined ? 'montant' : ''),
          type: offre.type ?? 'stage',
          domaine: offre.domaine ?? '',
          niveau_requis: offre.niveau_requis ?? '',
          experience: offre.experience ?? '',
          location: offre.location ?? '',
          pays: offre.pays ?? '',
          mode_travail: offre.mode_travail ?? 'sur_site',
          organisme: offre.organisme ?? '',
          lien_candidature: offre.lien_candidature ?? '',
          mode_candidature: offre.lien_candidature ? 'lien' : 'nimba',
          date_limite_candidature: offre.type === 'bourse' ? '' : (offre.date_limite_candidature ?? '').slice(0, 10),
          cv_anonyme: !!offre.cv_anonyme,
        } as any, { emitEvent: false });
        // Lot 6.1 : l'option ne se retire plus une fois des candidatures reçues
        this.anonymeVerrouille.set(!!offre.cv_anonyme && (offre.candidatures_count ?? 0) > 0);
        if (this.anonymeVerrouille()) this.formajoutoffre.controls.cv_anonyme.disable({ emitEvent: false });
        // L'admin peut aussi corriger l'offre d'une entreprise : pas d'organisme alors
        this.pourOrganisme.set(this.espaceAdmin && !offre.entreprise_id);
        this.majReglesCandidature();
        this.couverture.set(offre.couverture ?? []);
        this.majReglesLieu();
        this.majReglesRemuneration();
        this.formajoutoffre.controls.devise.setValue(offre.devise ?? DEVISE_PAR_PAYS[offre.pays ?? ''] ?? 'GNF');
        this.formajoutoffre.controls.mode_travail.updateValueAndValidity();
        // Lot C2 : mandat et client confidentiel
        this.mandatId.set(offre.mandat_id ?? null);
        this.clientConfidentiel.set(!!offre.client_confidentiel);
        this.chargement.set(false);
      },
      error: () => {
        this.notifications.erreur("Cette offre n'existe pas ou ne vous appartient pas.");
        this.router.navigate([this.listeOffres]);
      },
    });
  }

  /** Lot C2 : mandats proposés (en cours, plus celui déjà rattaché à l'offre) — compte cabinet seulement */
  private chargerMandats(): void {
    if (this.espaceAdmin || !this.auth.estCabinet() || !this.auth.peut('mandats')) return;
    const depuis = Number(this.route.snapshot.queryParamMap.get('mandat')) || null;
    this.cabinet.mandats({ statut: '' }).subscribe({
      next: (r) => {
        this.tousMandats.set(r.mandats);
        if (depuis && !this.modeEdition && r.mandats.some((m) => m.id === depuis)) {
          this.mandatId.set(depuis);
          this.mandatOrigine = depuis;
        }
        this.pourCabinet.set(true);
      },
      error: () => {},
    });
  }

  choisirMandat(valeur: string): void {
    const id = Number(valeur) || null;
    this.mandatId.set(id);
    if (!id) this.clientConfidentiel.set(false);
  }

  /** Formulaire incomplet : message, puis la page remonte jusqu'au premier champ à corriger */
  private montrerPremiereErreur(): void {
    this.notifications.erreur('Certains champs sont à corriger : ils sont signalés en rouge.');
    setTimeout(() => {
      const champ = this.hote.nativeElement.querySelector('.is-invalid, .invalid-feedback.d-block') as HTMLElement | null;
      if (!champ) return;
      champ.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const saisie = (champ.matches('input, select, textarea') ? champ : champ.parentElement?.querySelector('input, select, textarea')) as HTMLElement | null;
      saisie?.focus({ preventScroll: true });
    });
  }

  invalide(nom: string): boolean {
    const champ = this.formajoutoffre.get(nom);
    return !!champ && champ.touched && champ.invalid;
  }

  onsubmit(utiliserCredit = false): void {
    this.formajoutoffre.markAllAsTouched();
    if (this.enregistrement()) return;
    if (this.formajoutoffre.invalid) {
      this.montrerPremiereErreur();
      return;
    }

    const valeurs = { ...this.formajoutoffre.getRawValue() } as any;
    // Lot Confiance : montant, devise et période seulement pour « Montant ou fourchette »
    if (valeurs.remuneration !== 'montant') {
      valeurs.salaire = null;
      valeurs.salaire_max = null;
      valeurs.salaire_periode = null;
      valeurs.devise = null;
    } else if (valeurs.salaire_max === '' || valeurs.salaire_max === null) {
      valeurs.salaire_max = null;
    }
    valeurs.location = valeurs.location?.trim() || null;
    // Champs facultatifs vides -> null (effacés côté API en modification)
    valeurs.domaine = valeurs.domaine?.trim() || null;
    valeurs.niveau_requis = valeurs.niveau_requis || null;
    valeurs.experience = valeurs.experience || null;
    // Lot 2 premium : date limite vide = la date de début ; une bourse utilise sa date de fin
    valeurs.date_limite_candidature = valeurs.type === 'bourse' ? null : valeurs.date_limite_candidature || null;
    // Lot 2 : lien externe seulement si choisi ; organisme seulement pour l'admin
    valeurs.lien_candidature = this.parLien ? valeurs.lien_candidature.trim() : null;
    delete valeurs.mode_candidature;
    // Lot 6.1 : CV anonyme pour les candidatures reçues sur la plateforme
    valeurs.cv_anonyme = this.anonymeVerrouille() || (!this.parLien && !this.pourOrganisme() && !!valeurs.cv_anonyme);
    // Lot 3 : une bourse n'a ni mode de travail, ni rémunération, ni expérience demandée
    if (valeurs.type === 'bourse') {
      valeurs.couverture = this.COUVERTURES.map((c) => c.valeur).filter((v) => this.couverture().includes(v));
      valeurs.experience = null;
      delete valeurs.mode_travail;
      delete valeurs.salaire;
      delete valeurs.salaire_max;
      delete valeurs.salaire_periode;
      delete valeurs.remuneration;
      delete valeurs.devise;
    }
    if (this.pourOrganisme()) valeurs.organisme = valeurs.organisme.trim();
    else delete valeurs.organisme;

    // Lot C2 : mandat du client (compte cabinet)
    if (this.pourCabinet()) {
      valeurs.mandat_id = this.mandatId();
      valeurs.client_confidentiel = !!this.mandatId() && this.clientConfidentiel();
    }
    if (utiliserCredit) valeurs.utiliser_credit = true;
    this.blocage.set(null);
    this.enregistrement.set(true);
    const requete = this.modeEdition
      ? this.offreservice.updateOffre(this.offreId!, valeurs)
      : this.offreservice.AddOffer(valeurs);

    requete.subscribe({
      next: (reponse: any) => {
        // Lot Confiance : une offre suspecte attend la vérification de l'équipe avant d'être en ligne
        if (reponse?.en_verification) this.notifications.info(reponse.message || 'Votre offre est enregistrée. Notre équipe la vérifie avant sa mise en ligne (sous 24 h).');
        else this.notifications.succes(this.modeEdition ? 'Offre mise à jour.' : 'Offre publiée ! Elle est visible sur l’accueil et partageable.');
        this.router.navigate(this.mandatOrigine ? ['/entreprisedashboard/mandats', this.mandatOrigine] : [this.listeOffres]);
      },
      error: (err) => {
        this.enregistrement.set(false);
        const code = err?.error?.code;
        if (err?.status === 422 && (code === 'limite_offres' || code === 'credit_a_confirmer')) {
          this.blocage.set({ code, message: err.error.message });
          setTimeout(() => this.hote.nativeElement.querySelector('#blocage-offres')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
          return;
        }
        this.notifications.erreur(messageErreurApi(err, "L'enregistrement de l'offre a échoué."));
      },
    });
  }
}
