import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { KycService } from '../../services/kyc/kyc-service';
import { EntrepriseService } from '../../services/Inscription/entreprise-service';
import { NotificationService } from '../../services/notification/notification-service';
import { ACTIONS_KYC, DossierKyc, FORMES_JURIDIQUES, PieceKyc, STATUTS_PIECE, tailleLisible } from '../../models/kyc/kyc-model';
import { ETAPES_DOSSIER, etapeDuStatut, ouvrirFichier } from '../../shared/kyc/kyc-commun';
import { infoStatutEntreprise } from '../../shared/statut-entreprise';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { FicheAbonnement } from '../abonnements-admin/fiche-abonnement';
import { FicheMembres } from '../abonnements-admin/fiche-membres';
import { Historique } from '../historique/historique';

type Decision = 'valider' | 'completer' | 'refuser' | 'bloquer' | 'debloquer';

/**
 * KYC — examen du dossier d'une entreprise (back-office).
 * L'admin ouvre chaque pièce, la marque conforme ou non conforme (avec un
 * commentaire visible par l'entreprise), puis décide : valider (toutes les
 * pièces obligatoires conformes), demander des compléments, ou refuser.
 * Chaque décision est tracée (auteur, date, motif) et notifiée par email.
 */
@Component({
  selector: 'app-kyc-entreprise',
  imports: [TPipe, DatePipe, FormsModule, RouterLink, Confirmation, FicheAbonnement, FicheMembres, Historique],
  templateUrl: './kyc-entreprise.html',
  styleUrl: '../../shared/kyc/kyc.css',
})
export class KycEntreprise implements OnInit {
  private route = inject(ActivatedRoute);
  private kyc = inject(KycService);
  private entreprises = inject(EntrepriseService);
  private notifications = inject(NotificationService);

  readonly ETAPES = ETAPES_DOSSIER;
  readonly ACTIONS = ACTIONS_KYC;
  readonly STATUTS_PIECE = STATUTS_PIECE;
  readonly taille = tailleLisible;
  readonly infoStatut = infoStatutEntreprise;

  private readonly id = this.route.snapshot.paramMap.get('id')!;
  readonly idCompte = Number(this.id);
  readonly dossier = signal<DossierKyc | null>(null);
  readonly chargement = signal(true);
  readonly erreur = signal(false);
  /** Pièce en cours de vérification, et pièce dont on saisit le commentaire de refus */
  readonly verification = signal<string | null>(null);
  readonly pieceRefusee = signal<string | null>(null);
  commentaire = '';

  readonly decision = signal<Decision | null>(null);
  readonly decisionEnCours = signal(false);
  readonly erreurMotif = signal('');
  message = '';

  readonly LIBELLES_DECISION: Record<Decision, string> = {
    valider: 'Valider', completer: 'Envoyer la demande', refuser: 'Refuser', bloquer: 'Bloquer', debloquer: 'Débloquer',
  };

  readonly statut = computed(() => this.dossier()?.entreprise.statut ?? 'brouillon');
  readonly etape = computed(() => etapeDuStatut(this.statut()));
  readonly formeLibelle = computed(() => FORMES_JURIDIQUES.find((f) => f.code === this.dossier()?.entreprise.forme_juridique)?.libelle ?? '—');
  readonly obligatoires = computed(() => (this.dossier()?.pieces ?? []).filter((p) => p.obligatoire));
  readonly toutesConformes = computed(() => this.obligatoires().length > 0 && this.obligatoires().every((p) => p.document?.statut === 'conforme'));
  readonly nonConformes = computed(() => (this.dossier()?.pieces ?? []).filter((p) => p.document?.statut === 'non_conforme').length);
  readonly examinable = computed(() => ['en_cours', 'a_completer'].includes(this.statut()));

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement.set(true);
    this.erreur.set(false);
    this.kyc.dossierAdmin(this.id).subscribe({
      next: (d) => { this.dossier.set(d); this.chargement.set(false); },
      error: () => { this.chargement.set(false); this.erreur.set(true); },
    });
  }

  private recharger(): void {
    this.kyc.dossierAdmin(this.id).subscribe((d) => this.dossier.set(d));
  }

  voir(piece: PieceKyc): void {
    this.kyc.pieceAdmin(this.id, piece.type).subscribe({
      next: (f) => ouvrirFichier(f),
      error: () => this.notifications.erreur("Impossible d'ouvrir la pièce."),
    });
  }

  conforme(piece: PieceKyc): void {
    this.verifier(piece, 'conforme', null);
  }

  /** "Non conforme" : un commentaire est demandé (il est montré à l'entreprise). */
  refuserPiece(piece: PieceKyc): void {
    this.commentaire = piece.document?.commentaire ?? '';
    this.pieceRefusee.set(piece.type);
  }

  confirmerRefusPiece(piece: PieceKyc): void {
    if (!this.commentaire.trim()) return;
    this.verifier(piece, 'non_conforme', this.commentaire.trim());
  }

  private verifier(piece: PieceKyc, statut: 'conforme' | 'non_conforme', commentaire: string | null): void {
    this.verification.set(piece.type);
    this.kyc.verifierPiece(this.id, piece.type, statut, commentaire).subscribe({
      next: () => { this.verification.set(null); this.pieceRefusee.set(null); this.commentaire = ''; this.recharger(); },
      error: (err) => { this.verification.set(null); this.notifications.erreur(err?.error?.message ?? 'Vérification impossible.'); },
    });
  }

  // ---------- Décision ----------
  ouvrirDecision(d: Decision): void {
    this.message = '';
    this.erreurMotif.set('');
    this.decision.set(d);
  }

  readonly titreDecision = computed(() => ({
    valider: 'Valider cette entreprise ?', completer: 'Demander des compléments ?', refuser: 'Refuser cette entreprise ?',
    bloquer: 'Bloquer cette entreprise ?', debloquer: 'Débloquer cette entreprise ?',
  })[this.decision() ?? 'valider']);

  readonly messageDecision = computed(() => {
    const nom = this.dossier()?.entreprise.nom_entreprise ?? '';
    return ({
      valider: `${nom} pourra publier des offres et recevra le lien de son espace par email.`,
      bloquer: `${nom} ne pourra plus se connecter et ses offres seront masquées. Elle recevra le motif par email. Vous pourrez la débloquer à tout moment.`,
      debloquer: `${nom} pourra de nouveau se connecter et ses offres encore valables redeviendront visibles. Elle sera prévenue par email.`,
    } as Partial<Record<Decision, string>>)[this.decision() ?? 'valider'] ?? '';
  });

  confirmerDecision(): void {
    const d = this.decision();
    if (!d || this.decisionEnCours()) return;
    const texte = this.message.trim() || null;
    if (d === 'bloquer' && (texte ?? '').length < 10) {
      this.erreurMotif.set(texte ? 'Le motif doit faire au moins 10 caractères.' : 'Indiquez le motif du blocage : il sera envoyé à l\'entreprise.');
      return;
    }
    this.decisionEnCours.set(true);
    const appel = d === 'valider' ? this.entreprises.ValidateEntreprise(this.id)
      : d === 'refuser' ? this.entreprises.CancelEntreprise(this.id, texte)
      : d === 'bloquer' ? this.entreprises.bloquer(this.id, texte!)
      : d === 'debloquer' ? this.entreprises.debloquer(this.id)
      : this.kyc.demanderComplements(this.id, texte);
    appel.subscribe({
      next: (rep: { message: string; email_envoye?: boolean }) => {
        this.decisionEnCours.set(false);
        this.decision.set(null);
        rep.email_envoye === false ? this.notifications.avertissement(rep.message) : this.notifications.succes(rep.message);
        this.recharger();
      },
      error: (err) => {
        this.decisionEnCours.set(false);
        this.notifications.erreur(err?.error?.message ?? 'Action impossible.');
      },
    });
  }
}
