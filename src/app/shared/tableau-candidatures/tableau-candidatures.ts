import { TPipe } from '../preferences/traduction';
import { Component, computed, inject, input, model, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CandidatureModel } from '../../models/candidature/candidature-model';
import { CandidatureService, enregistrerFichier } from '../../services/candidature/candidature-service';
import { NotificationService } from '../../services/notification/notification-service';
import { AuthService } from '../../services/Auth/auth-service';
import { estEnCours, infoStatut, messageErreurApi } from '../statut-candidature';
import { libelleTypeProfil } from '../type-offre';
import { resumeProfil } from '../profil-candidat';

/** annuler : revenir sur une acceptation (lot A2, motif obligatoire) */
type Decision = 'entretien' | 'acceptee' | 'refusee' | 'annuler';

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
  imports: [TPipe, DatePipe, FormsModule, RouterLink],
  templateUrl: './tableau-candidatures.html',
})
export class TableauCandidatures {
  private candidatureService = inject(CandidatureService);
  private notifications = inject(NotificationService);
  readonly auth = inject(AuthService);

  readonly candidatures = model.required<CandidatureModel[]>();
  /** Afficher la colonne "Offre" (inutile sur la page d'une offre) */
  readonly afficherOffre = input(true);
  /** Afficher le nom de l'entreprise (vue admin) */
  readonly afficherEntreprise = input(false);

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

  /** Pas d'entretien dans le passé (même règle que l'API) */
  get maintenant(): string {
    const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 16);
  }

  nomCandidat(c: CandidatureModel): string {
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
  }

  choisirDecision(decision: Decision | null): void {
    const c = this.dossier();
    this.decision.set(decision);
    // Pré-remplissage : on reprend l'entretien déjà prévu le cas échéant
    this.message = decision === 'entretien' ? (c?.status === 'entretien' ? c.message_entreprise ?? '' : '') : '';
    this.dateEntretien = c?.date_entretien ? c.date_entretien.replace(' ', 'T').slice(0, 16) : '';
    this.lieuEntretien = c?.lieu_entretien ?? '';
  }

  /** Une acceptation ne se refuse plus : on l'annule (motif obligatoire) ; une annulation est définitive */
  peutRefuser(c: CandidatureModel): boolean {
    return !['refusee', 'acceptee', 'annulee', 'cloturee'].includes(c.status);
  }

  get decisionValide(): boolean {
    if (this.decision() === 'annuler') return this.message.trim().length >= 10;
    return this.decision() !== 'entretien' || (!!this.dateEntretien && this.dateEntretien > this.maintenant && !!this.lieuEntretien.trim());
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
      ...(decision === 'entretien' ? { date_entretien: this.dateEntretien, lieu_entretien: this.lieuEntretien.trim() } : {}),
    }).subscribe({
      next: (reponse) => {
        const maj = reponse.candidature;
        this.remplacer(c.id, {
          status: maj.status, message_entreprise: maj.message_entreprise,
          date_entretien: maj.date_entretien, lieu_entretien: maj.lieu_entretien, vue_le: maj.vue_le,
          ...(reponse.stage_id ? { stage: { id: reponse.stage_id, statut: 'convention' } } : {}),
        });
        const textes: Record<Exclude<Decision, 'annuler'>, string> = {
          entretien: `Entretien programmé avec ${this.nomCandidat(c)}.`,
          acceptee: reponse.stage_id
            ? `${reponse.message} (${this.nomCandidat(c)})`
            : `Candidature de ${this.nomCandidat(c)} acceptée.`,
          refusee: 'Candidature refusée. Le candidat est informé dans son espace.',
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

  /** Met à jour une candidature dans la liste ET dans le dossier ouvert. */
  private remplacer(id: string, champs: Partial<CandidatureModel>): void {
    this.candidatures.update((liste) => liste.map((x) => (x.id === id ? { ...x, ...champs } : x)));
    const ouvert = this.dossier();
    if (ouvert?.id === id) this.dossier.set({ ...ouvert, ...champs });
  }
}
