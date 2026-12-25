import { TPipe } from '../preferences/traduction';
import { Component, computed, inject, input, model, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ExperiencesVerifiees } from '../competences/experiences-verifiees';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CandidatureModel, ModeEntretien } from '../../models/candidature/candidature-model';
import { DUREES_ENTRETIEN, MODES_ENTRETIEN, erreurLieuEntretien, iconeEntretien, modeEntretien, ouEntretien } from '../entretien';
import { CandidatureService, enregistrerFichier } from '../../services/candidature/candidature-service';
import { NotificationService } from '../../services/notification/notification-service';
import { AuthService } from '../../services/Auth/auth-service';
import { estEnCours, infoStatut, messageErreurApi } from '../statut-candidature';
import { libelleTypeProfil } from '../type-offre';
import { resumeProfil } from '../profil-candidat';
import { ListeModeles, NoteInterne, RecrutementService, remplirModele } from '../../services/recrutement/recrutement-service';

/** annuler : revenir sur une acceptation (lot A2, motif obligatoire) */
type Decision = 'entretien' | 'acceptee' | 'refusee' | 'annuler';

/** Lot 6.1 : colonnes de la vue « Tableau » (une par statut existant) */
export const COLONNES = [
  { cle: 'en_attente', libelle: 'Nouvelles', statuts: ['en_attente'] },
  { cle: 'vue', libelle: 'Vues', statuts: ['vue'] },
  { cle: 'entretien', libelle: 'Entretien', statuts: ['entretien'] },
  { cle: 'acceptee', libelle: 'Acceptées', statuts: ['acceptee'] },
  { cle: 'refusee', libelle: 'Refusées', statuts: ['refusee', 'annulee', 'cloturee'] },
] as const;
type CleColonne = (typeof COLONNES)[number]['cle'];

/**
 * Tableau des candidatures REÇUES (entreprise / admin), partagé par :
 *  - Candidatures reçues (espace entreprise)
 *  - Détail d'une offre (espace entreprise)
 *  - Candidatures (espace admin)
 *
 * Priorité 2 — suivi réel : reçue -> vue -> entretien -> acceptée | refusée.
 *  - "Dossier" : profil complet du candidat, lettre, CV ; l'ouvrir marque
 *    la candidature comme "vue" (le candidat sait qu'elle a été lue) ;
 *  - "Programmer un entretien" : date, heure et lieu obligatoires ;
 *  - accepter / refuser avec un message facultatif au candidat
 *    (consignes, motif du refus) — fini les refus sans explication.
 *
 * "candidatures" est un model() : les changements de statut sont répercutés
 * dans la liste du composant parent (compteurs à jour sans rechargement).
 */
@Component({
  selector: 'app-tableau-candidatures',
  imports: [TPipe, DatePipe, FormsModule, RouterLink, ExperiencesVerifiees],
  templateUrl: './tableau-candidatures.html',
  styleUrl: './tableau-candidatures.css',
})
export class TableauCandidatures {
  private candidatureService = inject(CandidatureService);
  private notifications = inject(NotificationService);
  private recrutement = inject(RecrutementService);
  readonly auth = inject(AuthService);
  /** Notes internes et modèles : réservés à l'entreprise (pas à l'admin) */
  readonly estEntreprise = computed(() => this.auth.session()?.role === 'entreprise');

  readonly candidatures = model.required<CandidatureModel[]>();
  /** Afficher la colonne "Offre" (inutile sur la page d'une offre) */
  readonly afficherOffre = input(true);
  /** Afficher le nom de l'entreprise (vue admin) */
  readonly afficherEntreprise = input(false);
  /** Lot 6.1 : proposer la vue « Tableau » (page d'une offre) */
  readonly vueTableau = input(false);
  readonly vue = signal<'liste' | 'tableau'>('liste');
  readonly colonnes = COLONNES;

  readonly infoStatut = infoStatut;
  readonly libelleTypeProfil = libelleTypeProfil;
  readonly estEnCours = estEnCours;

  // ---------- Filtres ----------
  readonly filtre = signal<'' | 'a_traiter' | 'entretien' | 'acceptee' | 'refusee'>('');
  readonly filtres = [
    { valeur: '', libelle: 'Toutes' },
    { valeur: 'a_traiter', libelle: 'À traiter' },
    { valeur: 'entretien', libelle: 'Entretiens' },
    { valeur: 'acceptee', libelle: 'Acceptées' },
    { valeur: 'refusee', libelle: 'Refusées' },
  ] as const;

  private correspond(c: CandidatureModel, f: string): boolean {
    if (!f) return true;
    if (f === 'a_traiter') return c.status === 'en_attente' || c.status === 'vue';
    if (f === 'refusee') return c.status === 'refusee' || c.status === 'annulee';
    return c.status === f;
  }

  readonly affichees = computed(() => this.candidatures().filter((c) => this.correspond(c, this.filtre())));

  compter(f: string): number {
    return this.candidatures().filter((c) => this.correspond(c, f)).length;
  }

  // ---------- Dossier et décision ----------
  readonly dossier = signal<CandidatureModel | null>(null);
  /** Décision en cours de saisie dans le dossier (null = lecture) */
  readonly decision = signal<Decision | null>(null);
  readonly actionEnCours = signal<string | null>(null);
  message = '';
  dateEntretien = '';
  lieuEntretien = '';
  /** Lot 6.2 : mode, numéro, lien et durée (un champ par mode pour ne rien perdre en changeant d'avis) */
  modeEntretien: ModeEntretien = 'sur_place';
  telEntretien = '';
  lienEntretien = '';
  dureeEntretien = 30;
  readonly modesEntretien = MODES_ENTRETIEN;
  readonly dureesEntretien = DUREES_ENTRETIEN;
  readonly iconeEntretien = iconeEntretien;
  readonly ouEntretien = ouEntretien;

  /** Pas d'entretien dans le passé (même règle que l'API) */
  get maintenant(): string {
    const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 16);
  }

  nomCandidat(c: CandidatureModel): string {
    // Lot 6.1 : CV anonyme jusqu'à l'entretien
    if (c.anonyme) return c.libelle_anonyme ?? `Candidature n°${c.id}`;
    const p = c.user?.profile;
    return p?.prenom || p?.nom ? `${p?.prenom ?? ''} ${p?.nom ?? ''}`.trim() : 'Profil non complété';
  }

  /** Parcours selon le profil : études, diplôme ou expérience */
  formation(c: CandidatureModel): string {
    return resumeProfil(c.user?.profile);
  }

  /** Ouvre le dossier ; une candidature encore "reçue" passe à "vue". */
  ouvrirDossier(c: CandidatureModel, decision: Decision | null = null): void {
    this.dossier.set(c);
    this.choisirDecision(decision);
    this.chargerNotes(c);
    if (c.status === 'en_attente') {
      this.candidatureService.changerStatut(c.id, { status: 'vue' }).subscribe({
        next: () => this.remplacer(c.id, { status: 'vue', vue_le: new Date().toISOString() }),
        error: () => {}, // sans gravité : le statut "vue" n'est qu'informatif
      });
    }
  }

  fermerDossier(): void {
    this.dossier.set(null);
    this.decision.set(null);
    this.notes.set(null);
    this.noteEnEdition.set(null);
    this.nouvelleNote = '';
  }

  choisirDecision(decision: Decision | null): void {
    const c = this.dossier();
    this.decision.set(decision);
    // Pré-remplissage : on reprend l'entretien déjà prévu le cas échéant
    this.message = decision === 'entretien' ? (c?.status === 'entretien' ? c.message_entreprise ?? '' : '') : '';
    this.dateEntretien = c?.date_entretien ? c.date_entretien.replace(' ', 'T').slice(0, 16) : '';
    const mode = c?.status === 'entretien' ? modeEntretien(c) : 'sur_place';
    this.modeEntretien = mode;
    this.lieuEntretien = mode === 'sur_place' ? c?.lieu_entretien ?? '' : '';
    this.telEntretien = mode === 'telephone' ? c?.lieu_entretien ?? '' : '';
    this.lienEntretien = c?.lien_entretien ?? '';
    this.dureeEntretien = c?.duree_entretien ?? 30;
    this.modeleChoisi = '';
    if (decision && decision !== 'annuler') this.chargerModeles();
  }

  /** Une acceptation ne se refuse plus : on l'annule (motif obligatoire) ; une annulation est définitive */
  peutRefuser(c: CandidatureModel): boolean {
    return !['refusee', 'acceptee', 'annulee', 'cloturee'].includes(c.status);
  }

  get decisionValide(): boolean {
    if (this.decision() === 'annuler') return this.message.trim().length >= 10;
    return this.decision() !== 'entretien' || (!!this.dateEntretien && this.dateEntretien > this.maintenant && !this.erreurLieu);
  }

  /** Valeur du champ affiché selon le mode : adresse, numéro ou lien */
  get valeurLieu(): string {
    return this.modeEntretien === 'lien' ? this.lienEntretien : this.modeEntretien === 'telephone' ? this.telEntretien : this.lieuEntretien;
  }

  get erreurLieu(): string | null {
    return erreurLieuEntretien(this.modeEntretien, this.valeurLieu);
  }

  valider(): void {
    const c = this.dossier();
    const decision = this.decision();
    if (!c || !decision || !this.decisionValide || this.actionEnCours()) return;

    this.actionEnCours.set(`statut-${c.id}`);
    if (decision === 'annuler') {
      this.candidatureService.annulerAcceptation(c.id, this.message.trim()).subscribe({
        next: (reponse) => {
          const maj = reponse.candidature;
          this.remplacer(c.id, {
            status: maj.status, annulee_le: maj.annulee_le, motif_annulation: maj.motif_annulation,
            ...(c.stage ? { stage: { ...c.stage, statut: 'annule' } } : {}),
          });
          this.notifications.succes(reponse.message);
          this.actionEnCours.set(null);
          this.decision.set(null);
        },
        error: (err) => {
          this.notifications.erreur(messageErreurApi(err, "L'action a échoué."));
          this.actionEnCours.set(null);
        },
      });
      return;
    }
    this.candidatureService.changerStatut(c.id, {
      status: decision,
      message: this.message.trim() || null,
      ...(decision === 'entretien' ? {
        date_entretien: this.dateEntretien, mode_entretien: this.modeEntretien, duree_entretien: this.dureeEntretien,
        ...(this.modeEntretien === 'visio' ? {} : this.modeEntretien === 'lien' ? { lien_entretien: this.valeurLieu.trim() } : { lieu_entretien: this.valeurLieu.trim() }),
      } : {}),
    }).subscribe({
      next: (reponse) => {
        const maj = reponse.candidature;
        this.remplacer(c.id, {
          status: maj.status, message_entreprise: maj.message_entreprise,
          date_entretien: maj.date_entretien, lieu_entretien: maj.lieu_entretien, vue_le: maj.vue_le,
          mode_entretien: maj.mode_entretien, lien_entretien: maj.lien_entretien, duree_entretien: maj.duree_entretien,
          entretien_reponse: maj.entretien_reponse, entretien_reponse_le: maj.entretien_reponse_le,
          entretien_reponse_message: maj.entretien_reponse_message,
          ...(reponse.stage_id ? { stage: { id: reponse.stage_id, statut: 'convention' } } : {}),
        });
        const textes: Record<Exclude<Decision, 'annuler'>, string> = {
          entretien: `Entretien programmé avec ${this.nomCandidat(c)}.`,
          acceptee: reponse.stage_id
            ? `${reponse.message} (${this.nomCandidat(c)})`
            : `Candidature de ${this.nomCandidat(c)} acceptée.`,
          refusee: 'Candidature refusée. Le candidat est prévenu par email.',
        };
        this.notifications.succes(textes[decision]);
        this.actionEnCours.set(null);
        this.decision.set(null);
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, "L'action a échoué."));
        this.actionEnCours.set(null);
      },
    });
  }

  /** Pas d'acceptation sans entretien : un entretien doit avoir eu lieu (règle aussi appliquée par l'API) */
  entretienPasse(c: CandidatureModel): boolean {
    return !!c.date_entretien && new Date(c.date_entretien).getTime() <= Date.now();
  }

  /** Lot 6.2 : ajouter l'entretien à l'agenda (fichier .ics) */
  ajouterAgenda(c: CandidatureModel): void {
    this.actionEnCours.set(`ics-${c.id}`);
    this.candidatureService.telechargerEntretienIcs(c.id).subscribe({
      next: (blob) => {
        enregistrerFichier(blob, `entretien-${c.id}.ics`);
        this.actionEnCours.set(null);
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, 'Le fichier agenda est indisponible.'));
        this.actionEnCours.set(null);
      },
    });
  }

  telechargerLettre(c: CandidatureModel): void {
    this.actionEnCours.set(`lettre-${c.id}`);
    this.candidatureService.telechargerLettre(c.id).subscribe({
      next: (blob) => {
        enregistrerFichier(blob, `Lettre-${this.nomCandidat(c).replace(/\s+/g, '-')}.pdf`);
        this.actionEnCours.set(null);
        if (c.status === 'en_attente') this.remplacer(c.id, { status: 'vue' });
      },
      error: () => {
        this.notifications.erreur('Impossible de télécharger la lettre.');
        this.actionEnCours.set(null);
      },
    });
  }

  telechargerCv(c: CandidatureModel): void {
    this.actionEnCours.set(`cv-${c.id}`);
    this.candidatureService.telechargerCv(c.id).subscribe({
      next: (blob) => {
        enregistrerFichier(blob, `CV-${this.nomCandidat(c).replace(/\s+/g, '-')}.pdf`);
        this.actionEnCours.set(null);
        // L'API marque la candidature "vue" à l'ouverture du CV
        if (c.status === 'en_attente') this.remplacer(c.id, { status: 'vue' });
      },
      error: () => {
        this.notifications.erreur('Impossible de télécharger le CV.');
        this.actionEnCours.set(null);
      },
    });
  }

  // ---------- Lot 6.1 : notes internes ----------
  readonly notes = signal<NoteInterne[] | null>(null);
  readonly noteEnEdition = signal<number | null>(null);
  nouvelleNote = '';
  texteEdition = '';

  peutNoter(): boolean {
    return this.estEntreprise() && this.auth.peut('candidatures');
  }

  private chargerNotes(c: CandidatureModel): void {
    this.notes.set(null);
    if (!this.peutNoter()) return;
    this.recrutement.notes(c.id).subscribe({
      next: (r) => { if (this.dossier()?.id === c.id) this.notes.set(r.notes); },
      error: () => this.notes.set([]),
    });
  }

  ajouterNote(): void {
    const c = this.dossier();
    const texte = this.nouvelleNote.trim();
    if (!c || !texte || this.actionEnCours()) return;
    this.actionEnCours.set('note');
    this.recrutement.ajouterNote(c.id, texte).subscribe({
      next: (r) => {
        this.notes.update((n) => [...(n ?? []), r.note]);
        this.remplacer(c.id, { notes_count: (c.notes_count ?? 0) + 1 });
        this.nouvelleNote = '';
        this.actionEnCours.set(null);
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, "La note n'a pas pu être ajoutée."));
        this.actionEnCours.set(null);
      },
    });
  }

  modifierNote(n: NoteInterne): void {
    this.noteEnEdition.set(n.id);
    this.texteEdition = n.texte;
  }

  enregistrerNote(n: NoteInterne): void {
    const texte = this.texteEdition.trim();
    if (!texte || this.actionEnCours()) return;
    this.actionEnCours.set('note');
    this.recrutement.modifierNote(n.id, texte).subscribe({
      next: (r) => {
        this.notes.update((liste) => (liste ?? []).map((x) => (x.id === n.id ? r.note : x)));
        this.noteEnEdition.set(null);
        this.actionEnCours.set(null);
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, "La note n'a pas pu être modifiée."));
        this.actionEnCours.set(null);
      },
    });
  }

  supprimerNote(n: NoteInterne): void {
    const c = this.dossier();
    if (!c || this.actionEnCours()) return;
    this.actionEnCours.set('note');
    this.recrutement.supprimerNote(n.id).subscribe({
      next: () => {
        this.notes.update((liste) => (liste ?? []).filter((x) => x.id !== n.id));
        this.remplacer(c.id, { notes_count: Math.max(0, (c.notes_count ?? 1) - 1) });
        this.actionEnCours.set(null);
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, "La note n'a pas pu être retirée."));
        this.actionEnCours.set(null);
      },
    });
  }

  // ---------- Lot 6.1 : modèles de messages ----------
  readonly modeles = signal<ListeModeles | null>(null);
  modeleChoisi = '';

  private chargerModeles(): void {
    if (this.modeles() || !this.estEntreprise() || !this.auth.peutAgir('decider')) return;
    this.recrutement.modeles().subscribe({ next: (m) => this.modeles.set(m), error: () => {} });
  }

  modelesPour(d: Decision) {
    return (this.modeles()?.modeles ?? []).filter((m) => m.statut === d);
  }

  appliquerModele(id: string): void {
    const c = this.dossier();
    const m = this.modeles()?.modeles.find((x) => String(x.id) === id);
    if (!c || !m) return;
    this.message = remplirModele(m.texte, {
      prenom: c.anonyme ? '' : c.user?.profile?.prenom,
      offre: c.offre?.titre,
      entreprise: this.modeles()?.entreprise,
    });
  }

  // ---------- Lot 6.1 : vue « Tableau » ----------
  readonly glissee = signal<string | null>(null);
  readonly survol = signal<CleColonne | null>(null);

  dansColonne(cle: CleColonne): CandidatureModel[] {
    const col = COLONNES.find((x) => x.cle === cle)!;
    return this.candidatures().filter((c) => (col.statuts as readonly string[]).includes(c.status));
  }

  colonneDe(c: CandidatureModel): CleColonne | null {
    return COLONNES.find((x) => (x.statuts as readonly string[]).includes(c.status))?.cle ?? null;
  }

  deposer(cle: CleColonne): void {
    const c = this.candidatures().find((x) => x.id === this.glissee());
    this.glissee.set(null);
    this.survol.set(null);
    if (c) this.deplacer(c, cle);
  }

  /**
   * Déplacer une carte = la même décision que dans la liste, avec les mêmes règles
   * (entretien obligatoire avant d'accepter, pas de retour à « Nouvelle »…).
   */
  deplacer(c: CandidatureModel, cible: string): void {
    if (!cible || this.colonneDe(c) === cible || !this.auth.peutAgir('decider')) return;
    const refus = (texte: string) => this.notifications.erreur(texte);
    switch (cible) {
      case 'en_attente':
        return refus('Une candidature ne revient jamais à « Nouvelle ».');
      case 'vue':
        return c.status === 'en_attente' ? this.ouvrirDossier(c) : refus('Une candidature déjà traitée ne revient pas à « Vue ».');
      case 'entretien':
        return this.estEnCours(c.status) ? this.ouvrirDossier(c, 'entretien') : refus('Cette candidature est déjà décidée.');
      case 'acceptee':
        if (c.status === 'annulee' || c.status === 'cloturee') return refus('Cette candidature est close : la décision est définitive.');
        if (!this.entretienPasse(c)) return refus(c.date_entretien ? 'Vous pourrez accepter après l\'entretien.' : 'Programmez d\'abord un entretien.');
        return this.ouvrirDossier(c, 'acceptee');
      case 'refusee':
        if (c.status === 'acceptee') return this.ouvrirDossier(c, 'annuler');
        return this.peutRefuser(c) ? this.ouvrirDossier(c, 'refusee') : refus('Cette candidature est close : la décision est définitive.');
    }
  }

  /** Met à jour une candidature dans la liste ET dans le dossier ouvert. */
  private remplacer(id: string, champs: Partial<CandidatureModel>): void {
    this.candidatures.update((liste) => liste.map((x) => (x.id === id ? { ...x, ...champs } : x)));
    const ouvert = this.dossier();
    if (ouvert?.id === id) this.dossier.set({ ...ouvert, ...champs });
  }
}
