import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TPipe } from '../preferences/traduction';
import { ChoixPays } from '../choix-pays/choix-pays';
import { GroupePays } from '../pays-du-monde';
import { PAYS } from '../profil-candidat';
import { Confirmation } from '../confirmation/confirmation';
import { ChoixCompetences } from '../competences/choix-competences';
import { CATEGORIES_PETIT_BOULOT, infoCategorie } from '../type-offre';
import { DEVISE_PAR_PAYS, DEVISES, libelleDevise, PERIODES_PETIT_BOULOT, PeriodeSalaire, RemunerationPipe } from '../lieu-offre';
import { infoStatut, messageErreurApi } from '../statut-candidature';
import { CandidatureService, enregistrerFichier } from '../../services/candidature/candidature-service';
import { stockage } from '../stockage';
import { NotificationService } from '../../services/notification/notification-service';
import { EtatPetitBoulot, MesPetitsBoulots, MonPetitBoulot, PetitBoulotService, ReponseRecue, ReponsesRecues, SaisiePetitBoulot } from '../../services/petit-boulot/petit-boulot-service';

/** Lot A3.3 : ce que la personne qui publie peut décider sur une réponse */
export type DecisionReponse = 'retenir' | 'refuser' | 'terminer' | 'annuler';

/** Lot A3.3 : badge d'une réponse reçue (vue de la personne qui publie) */
export function statutReponse(r: Pick<ReponseRecue, 'status' | 'annulee_par'>): { libelle: string; badge: string; icone: string } {
  const base = infoStatut(r.status);
  const libelles: Record<string, string> = {
    en_attente: 'Nouvelle', vue: 'Lue', retenue: 'Retenue', refusee: 'Refusée', terminee: 'Mission terminée',
    annulee: r.annulee_par === 'candidat' ? 'Désistement' : 'Annulée',
  };
  return { ...base, libelle: libelles[r.status] ?? base.libelle };
}

/** Où en est la vérification d'identité de la personne (une entreprise : toujours « verifiee ») */
export type EtatIdentitePublication = 'verifiee' | 'en_attente' | 'a_faire';

const BROUILLON = 'nj-brouillon-petit-boulot';
const HEURE = 3600_000;

/** Badge de l'état d'un petit boulot */
export const ETATS_PETIT_BOULOT: Record<EtatPetitBoulot, { libelle: string; badge: string; icone: string; aide?: string }> = {
  en_ligne: { libelle: 'En ligne', badge: 'badge-statut badge-acceptee', icone: 'ri-checkbox-circle-line' },
  en_verification: { libelle: 'En vérification', badge: 'badge-statut badge-attente', icone: 'ri-time-line',
    aide: 'Notre équipe le vérifie avant sa mise en ligne (sous 24 h).' },
  retire: { libelle: 'Retiré par notre équipe', badge: 'badge-statut badge-refusee', icone: 'ri-close-circle-line',
    aide: 'Ce petit boulot ne respecte pas les règles de la plateforme : il n\'est plus visible.' },
  commence: { libelle: 'Commencé', badge: 'badge-statut badge-neutre', icone: 'ri-play-circle-line',
    aide: 'La mission a commencé : elle n\'est plus affichée.' },
};

/** "2026-12-25T08:00" (heure locale) pour un champ datetime-local */
export function versChampDate(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`;
}

/**
 * Lot A3.2 — « Mes missions » : publier, modifier et retirer ses petits boulots.
 * Utilisé dans l'espace candidat (particulier à l'identité vérifiée) et dans
 * l'espace entreprise. Un particulier non vérifié peut préparer sa mission
 * (brouillon gardé sur l'appareil) ; le bouton « Publier » devient alors
 * « Faire vérifier mon identité ».
 */
@Component({
  selector: 'app-gestion-petits-boulots',
  imports: [TPipe, DatePipe, ReactiveFormsModule, RouterLink, ChoixPays, Confirmation, RemunerationPipe, ChoixCompetences],
  templateUrl: './gestion-petits-boulots.html',
  styleUrl: './gestion-petits-boulots.css',
})
export class GestionPetitsBoulots implements OnInit {
  private service = inject(PetitBoulotService);
  private notifications = inject(NotificationService);
  private candidatures = inject(CandidatureService);
  private fb = inject(FormBuilder);

  readonly particulier = input(false);
  readonly etatIdentite = input<EtatIdentitePublication>('verifiee');
  /** Le particulier demande à faire vérifier son identité (la page fait défiler jusqu'au formulaire) */
  readonly verifierIdentite = output<void>();
  /** Lien vers la page publique d'un petit boulot */
  readonly lienPublic = input<string>('/offres');

  readonly CATEGORIES = CATEGORIES_PETIT_BOULOT;
  readonly PERIODES = PERIODES_PETIT_BOULOT;
  readonly DEVISES = DEVISES;
  readonly ETATS = ETATS_PETIT_BOULOT;
  readonly PAYS_AFRIQUE: readonly GroupePays[] = [{ continent: 'Afrique', pays: PAYS }];
  readonly libelleDevise = libelleDevise;
  readonly infoCategorie = infoCategorie;

  readonly donnees = signal<MesPetitsBoulots | null>(null);
  readonly chargement = signal(true);
  readonly formulaireOuvert = signal(false);
  /** null = nouvelle mission */
  readonly enModification = signal<MonPetitBoulot | null>(null);
  readonly envoi = signal(false);
  readonly tentative = signal(false);
  readonly aRetirer = signal<MonPetitBoulot | null>(null);
  readonly retrait = signal(false);

  readonly form = this.fb.nonNullable.group({
    titre: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(150)]],
    categorie: ['', Validators.required],
    description: ['', [Validators.required, Validators.minLength(30), Validators.maxLength(3000)]],
    pays: ['Guinée', Validators.required],
    a_distance: [false],
    ville: [''],
    quartier: [''],
    debut: ['', Validators.required],
    fin: ['', Validators.required],
    nombre_personnes: [1, [Validators.required, Validators.min(1), Validators.max(10)]],
    salaire: [null as number | null, [Validators.required, Validators.min(1)]],
    devise: ['GNF', Validators.required],
    salaire_periode: ['mission' as PeriodeSalaire, Validators.required],
  });

  readonly liste = computed(() => this.donnees()?.petits_boulots ?? []);
  readonly limites = computed(() => this.donnees()?.limites ?? null);
  readonly limiteAtteinte = computed(() => {
    const l = this.limites();
    return !!l && (l.en_ligne >= l.max_en_ligne || l.cette_semaine >= l.max_par_semaine);
  });
  readonly peutPublier = computed(() => !this.particulier() || this.etatIdentite() === 'verifiee');
  readonly minDebut = signal(versChampDate(new Date()));

  ngOnInit(): void {
    if (this.particulier()) this.restaurerBrouillon();
    this.form.controls.pays.valueChanges.subscribe((pays) => {
      const devise = DEVISE_PAR_PAYS[pays];
      if (devise && !this.form.controls.devise.dirty) this.form.controls.devise.setValue(devise);
    });
    this.form.valueChanges.subscribe(() => {
      if (this.particulier() && !this.enModification()) stockage.setItem(BROUILLON, JSON.stringify(this.form.getRawValue()));
    });
    this.charger();
  }

  charger(): void {
    this.chargement.set(true);
    this.service.mes().subscribe({
      next: (d) => {
        this.donnees.set(d);
        this.chargement.set(false);
        // Première visite : le formulaire est ouvert d'emblée
        if (!d.petits_boulots.length) this.formulaireOuvert.set(true);
      },
      error: (e) => {
        this.chargement.set(false);
        this.notifications.erreur(messageErreurApi(e, 'Vos petits boulots n\'ont pas pu être chargés.'));
      },
    });
  }

  lieu(p: MonPetitBoulot): string {
    return [p.quartier, p.ville].filter(Boolean).join(', ');
  }

  nouveau(): void {
    this.enModification.set(null);
    this.tentative.set(false);
    if (!this.particulier() || !stockage.getItem(BROUILLON)) this.reinitialiser();
    this.minDebut.set(versChampDate(new Date()));
    this.formulaireOuvert.set(true);
  }

  modifier(p: MonPetitBoulot): void {
    this.enModification.set(p);
    this.tentative.set(false);
    this.form.reset({
      titre: p.titre, categorie: p.categorie, description: p.description, pays: p.pays, a_distance: p.a_distance,
      ville: p.ville ?? '', quartier: p.quartier ?? '', debut: versChampDate(new Date(p.debut_le)), fin: versChampDate(new Date(p.fin_le)),
      nombre_personnes: p.nombre_personnes, salaire: Number(p.salaire), devise: p.devise, salaire_periode: p.salaire_periode,
    });
    this.formulaireOuvert.set(true);
  }

  fermer(): void {
    this.formulaireOuvert.set(false);
    this.enModification.set(null);
  }

  private reinitialiser(): void {
    this.form.reset({ pays: 'Guinée', devise: 'GNF', nombre_personnes: 1, salaire_periode: 'mission', a_distance: false });
  }

  private restaurerBrouillon(): void {
    try {
      const brouillon = JSON.parse(stockage.getItem(BROUILLON) ?? 'null');
      if (brouillon && typeof brouillon === 'object') this.form.patchValue(brouillon);
    } catch {
      stockage.removeItem(BROUILLON);
    }
  }

  /** Erreur du champ, affichée après une tentative d'envoi */
  erreur(champ: keyof typeof this.form.controls): boolean {
    return this.tentative() && this.form.controls[champ].invalid;
  }

  erreurVille(): boolean {
    return this.tentative() && !this.form.controls.a_distance.value && !this.form.controls.ville.value.trim();
  }

  /** Contrôle des dates : début dans le futur, durée d'1 heure à 30 jours */
  erreurDates(): string | null {
    const { debut, fin } = this.form.getRawValue();
    if (!debut || !fin) return null;
    const d = new Date(debut).getTime();
    const f = new Date(fin).getTime();
    if (d <= Date.now()) return 'La date de début doit être dans le futur.';
    if (f - d < HEURE) return 'La mission doit durer au moins 1 heure.';
    if (f - d > 30 * 24 * HEURE) return 'Une mission dure 30 jours au maximum.';
    return null;
  }

  envoyer(): void {
    if (!this.peutPublier()) {
      this.verifierIdentite.emit();
      return;
    }
    this.tentative.set(true);
    if (this.form.invalid || this.erreurVille() || this.erreurDates()) {
      this.notifications.erreur('Vérifiez les champs signalés en rouge.');
      return;
    }
    const v = this.form.getRawValue();
    const saisie: SaisiePetitBoulot = {
      titre: v.titre.trim(), description: v.description.trim(), categorie: v.categorie, pays: v.pays, a_distance: v.a_distance,
      ville: v.a_distance ? null : v.ville.trim(), quartier: v.a_distance ? null : (v.quartier.trim() || null),
      debut_le: new Date(v.debut).toISOString(), fin_le: new Date(v.fin).toISOString(),
      nombre_personnes: Number(v.nombre_personnes), salaire: Number(v.salaire), devise: v.devise, salaire_periode: v.salaire_periode,
    };
    const existant = this.enModification();
    this.envoi.set(true);
    (existant ? this.service.modifier(existant.id, saisie) : this.service.publier(saisie)).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.notifications.succes(r.message);
        if (!existant) stockage.removeItem(BROUILLON);
        this.fermer();
        this.reinitialiser();
        this.charger();
      },
      error: (e) => {
        this.envoi.set(false);
        this.notifications.erreur(messageErreurApi(e, 'Le petit boulot n\'a pas pu être enregistré.'));
      },
    });
  }

  // ---------- Lot A3.3 : réponses reçues ----------

  readonly statutReponse = statutReponse;
  /** Mission dont les réponses sont affichées */
  readonly ouverte = signal<number | null>(null);
  readonly reponses = signal<ReponsesRecues | null>(null);
  readonly chargementReponses = signal(false);
  /** Décision en attente de confirmation (retenir, refuser, terminer, annuler) */
  readonly decision = signal<{ action: DecisionReponse; reponse: ReponseRecue } | null>(null);
  readonly texteDecision = signal('');
  readonly erreurDecision = signal<string | null>(null);
  readonly decisionEnCours = signal(false);
  /** Lot 7.1 : « Mission terminée » — compétences confirmées (3 au plus) et recommandation, facultatives */
  readonly competencesChoisies = signal<string[]>([]);
  readonly recommande = signal<boolean | null>(null);
  readonly cvEnCours = signal<number | null>(null);

  readonly placesRestantes = computed(() => {
    const r = this.reponses();
    return r ? Math.max(0, r.petit_boulot.nombre_personnes - r.retenues) : 0;
  });

  basculerReponses(p: MonPetitBoulot): void {
    if (this.ouverte() === p.id) {
      this.ouverte.set(null);
      return;
    }
    this.ouverte.set(p.id);
    this.reponses.set(null);
    this.chargementReponses.set(true);
    this.service.reponses(p.id).subscribe({
      next: (r) => {
        this.reponses.set(r);
        this.chargementReponses.set(false);
        // Ouvrir la liste marque les réponses comme lues
        this.majMission(p.id, { reponses_nouvelles: 0 });
      },
      error: (e) => {
        this.chargementReponses.set(false);
        this.ouverte.set(null);
        this.notifications.erreur(messageErreurApi(e, 'Impossible de charger les réponses.'));
      },
    });
  }

  peutRetenir(r: ReponseRecue): boolean {
    const pb = this.reponses()?.petit_boulot;
    return !!pb && !pb.commence && ['en_attente', 'vue', 'refusee'].includes(r.status) && this.placesRestantes() > 0;
  }

  lienTel(tel: string): string {
    return 'tel:' + tel.replace(/[^0-9+]/g, '');
  }

  demander(action: DecisionReponse, reponse: ReponseRecue): void {
    this.texteDecision.set('');
    this.erreurDecision.set(null);
    this.competencesChoisies.set([]);
    this.recommande.set(null);
    this.decision.set({ action, reponse });
  }

  confirmerDecision(): void {
    const d = this.decision();
    if (!d) return;
    const texte = this.texteDecision().trim();
    if (d.action === 'annuler' && texte.length < 10) {
      this.erreurDecision.set('Le motif doit faire au moins 10 caractères.');
      return;
    }
    const corps = d.action === 'annuler' ? { motif: texte } : d.action === 'refuser' && texte ? { message: texte }
      : d.action === 'terminer' ? { competences: this.competencesChoisies(), ...(this.recommande() === null ? {} : { recommande: this.recommande()! }) } : {};
    this.decisionEnCours.set(true);
    this.service.decider(d.reponse.id, d.action, corps).subscribe({
      next: (r) => {
        this.decisionEnCours.set(false);
        this.decision.set(null);
        this.notifications.succes(r.message);
        this.reponses.update((liste) => {
          if (!liste) return liste;
          const reponses = liste.reponses.map((x) => (x.id === r.reponse.id ? r.reponse : x));
          return { ...liste, reponses, retenues: reponses.filter((x) => x.status === 'retenue' || x.status === 'terminee').length };
        });
        const pb = this.ouverte();
        if (pb) this.majMission(pb, { retenues: this.reponses()?.retenues ?? 0 });
      },
      error: (e) => {
        this.decisionEnCours.set(false);
        this.erreurDecision.set(messageErreurApi(e, 'La décision n\'a pas pu être enregistrée.'));
      },
    });
  }

  telechargerCv(r: ReponseRecue): void {
    this.cvEnCours.set(r.id);
    this.candidatures.telechargerCv(String(r.id)).subscribe({
      next: (blob) => {
        enregistrerFichier(blob, `CV-${r.nom}.pdf`);
        this.cvEnCours.set(null);
      },
      error: () => {
        this.notifications.erreur('Impossible de télécharger le CV.');
        this.cvEnCours.set(null);
      },
    });
  }

  private majMission(id: number, champs: Partial<MonPetitBoulot>): void {
    this.donnees.update((d) => d && { ...d, petits_boulots: d.petits_boulots.map((p) => (p.id === id ? { ...p, ...champs } : p)) });
  }

  confirmerRetrait(): void {
    const p = this.aRetirer();
    if (!p) return;
    this.retrait.set(true);
    this.service.retirer(p.id).subscribe({
      next: (r) => {
        this.retrait.set(false);
        this.aRetirer.set(null);
        this.notifications.succes(r.message);
        this.charger();
      },
      error: (e) => {
        this.retrait.set(false);
        this.notifications.erreur(messageErreurApi(e, 'Le petit boulot n\'a pas pu être retiré.'));
      },
    });
  }
}
