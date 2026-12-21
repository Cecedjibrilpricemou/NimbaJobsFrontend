import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { OffreAModerer, SignalementService } from '../../services/signalement/signalement-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { DECISIONS_MODERATION, DecisionModeration, infoModeration } from '../../shared/signalement';
import { infoTypeOffre } from '../../shared/type-offre';

type Onglet = 'a_traiter' | 'traitees' | 'signaux';

/**
 * Lot Confiance — page admin « Signalements ».
 *  - À traiter : offres signalées par des personnes ou bloquées par la détection
 *    automatique ; l'admin rétablit, retire l'offre ou suspend l'entreprise.
 *  - Traitées : les 50 dernières décisions.
 *  - Signaux d'arnaque : la liste des mots qui bloquent une offre (jamais publique).
 */
@Component({
  selector: 'app-signalements-admin',
  imports: [TPipe, DatePipe, RouterLink],
  templateUrl: './signalements-admin.html',
  styleUrl: './signalements-admin.css',
})
export class SignalementsAdmin implements OnInit {
  private service = inject(SignalementService);
  private notifications = inject(NotificationService);

  readonly DECISIONS = DECISIONS_MODERATION;
  readonly infoModeration = infoModeration;
  readonly infoTypeOffre = infoTypeOffre;
  readonly onglet = signal<Onglet>('a_traiter');
  readonly offres = signal<OffreAModerer[]>([]);
  readonly aTraiter = signal<number | null>(null);
  readonly chargement = signal(true);
  readonly enCours = signal<number | null>(null);
  /** Offre dont le formulaire de suspension est ouvert */
  readonly suspensionOuverte = signal<number | null>(null);
  readonly motifSuspension = signal('');

  /* ---------- Signaux d'arnaque ---------- */
  readonly texteSignaux = signal('');
  readonly defauts = signal<string[]>([]);
  readonly enregistrementSignaux = signal(false);
  readonly nombreSignaux = computed(() => this.lignes(this.texteSignaux()).length);

  ngOnInit(): void {
    this.ouvrir('a_traiter');
  }

  ouvrir(onglet: Onglet): void {
    this.onglet.set(onglet);
    this.suspensionOuverte.set(null);
    this.chargement.set(true);
    if (onglet === 'signaux') {
      this.service.signaux().subscribe({
        next: (r) => {
          this.texteSignaux.set(r.signaux.join('\n'));
          this.defauts.set(r.defauts);
          this.chargement.set(false);
        },
        error: (e) => this.echec(e, 'La liste des signaux n’a pas pu être chargée.'),
      });
      return;
    }
    this.service.aTraiter(onglet).subscribe({
      next: (r) => {
        this.offres.set(r.offres);
        if (onglet === 'a_traiter') this.aTraiter.set(r.offres.length);
        this.chargement.set(false);
      },
      error: (e) => this.echec(e, 'Les signalements n’ont pas pu être chargés.'),
    });
  }

  private echec(e: unknown, message: string): void {
    this.chargement.set(false);
    this.notifications.erreur(messageErreurApi(e, message));
  }

  /** Signalements encore en attente d'une décision */
  enAttente(o: OffreAModerer) {
    return o.signalements.filter((s) => s.statut === 'en_attente');
  }

  libelleDecision(decision: DecisionModeration | null): string {
    return this.DECISIONS.find((d) => d.valeur === decision)?.libelle ?? '';
  }

  ouvrirSuspension(id: number): void {
    this.motifSuspension.set('');
    this.suspensionOuverte.set(id);
  }

  decider(o: OffreAModerer, decision: DecisionModeration): void {
    if (decision === 'suspendre' && this.suspensionOuverte() !== o.id) { this.ouvrirSuspension(o.id); return; }
    const motif = decision === 'suspendre' ? this.motifSuspension().trim() : null;
    if (decision === 'suspendre' && !motif) return;

    this.enCours.set(o.id);
    this.service.decider(o.id, decision, motif).subscribe({
      next: (r) => {
        this.enCours.set(null);
        this.suspensionOuverte.set(null);
        this.notifications.succes(r.message);
        this.offres.update((liste) => liste.filter((x) => x.id !== o.id));
        this.aTraiter.update((n) => Math.max(0, (n ?? 1) - 1));
      },
      error: (e) => {
        this.enCours.set(null);
        this.notifications.erreur(messageErreurApi(e, 'La décision n’a pas pu être enregistrée.'));
      },
    });
  }

  /** Une ligne = un signal ; lignes vides et doublons ignorés */
  private lignes(texte: string): string[] {
    const vus = new Set<string>();
    return texte.split('\n').map((l) => l.trim()).filter((l) => l && !vus.has(l.toLowerCase()) && vus.add(l.toLowerCase()));
  }

  remettreDefauts(): void {
    this.texteSignaux.set(this.defauts().join('\n'));
  }

  enregistrerSignaux(): void {
    const signaux = this.lignes(this.texteSignaux());
    const tropCourt = signaux.find((s) => s.length < 3);
    if (tropCourt) { this.notifications.erreur(`« ${tropCourt} » est trop court : 3 caractères au minimum.`); return; }
    this.enregistrementSignaux.set(true);
    this.service.enregistrerSignaux(signaux).subscribe({
      next: (r) => {
        this.enregistrementSignaux.set(false);
        this.texteSignaux.set(r.signaux.join('\n'));
        this.notifications.succes(r.message);
      },
      error: (e) => {
        this.enregistrementSignaux.set(false);
        this.notifications.erreur(messageErreurApi(e, 'La liste n’a pas pu être enregistrée.'));
      },
    });
  }
}
