import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpEventType } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { TPipe } from '../../shared/preferences/traduction';
import { EtatIdentite, IdentiteService } from '../../services/identite/identite-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { erreurPiece, pourcentageEnvoi, reduirePhoto } from '../../shared/envoi-fichier';
import { EtatIdentitePublication, GestionPetitsBoulots } from '../../shared/petits-boulots/gestion-petits-boulots';

type Face = 'recto' | 'verso';

/** Fichier choisi, déjà allégé s'il s'agit d'une photo */
interface PieceChoisie { fichier: File; origine: number; }

/**
 * Espace candidat — « Mes petits boulots » (A3.1).
 * Avant de publier un petit boulot, la personne fait vérifier sa pièce
 * d'identité une seule fois par l'équipe NimbaJobs.
 */
@Component({
  selector: 'app-petits-boulots',
  imports: [TPipe, DatePipe, RouterLink, GestionPetitsBoulots],
  templateUrl: './petits-boulots.html',
  styleUrl: './petits-boulots.css',
})
export class PetitsBoulots implements OnInit, OnDestroy {
  private service = inject(IdentiteService);
  private notifications = inject(NotificationService);

  readonly FACES: Face[] = ['recto', 'verso'];
  readonly etat = signal<EtatIdentite | null>(null);
  readonly chargement = signal(true);
  readonly sansProfil = signal(false);

  readonly typePiece = signal('');
  readonly telephone = signal('');
  readonly pieces = signal<Record<Face, PieceChoisie | null>>({ recto: null, verso: null });
  readonly preparation = signal<Face | null>(null);
  /** null : pas d'envoi ; -1 : envoi lancé, en attente du premier pourcentage */
  readonly progression = signal<number | null>(null);
  readonly tentative = signal(false);
  private envoiEnCours?: Subscription;

  readonly statut = computed(() => this.etat()?.verification?.statut ?? null);
  /** Lot A3.2 : la publication s'ouvre une fois l'identité vérifiée */
  readonly etatPublication = computed<EtatIdentitePublication>(() =>
    this.statut() === 'verifiee' ? 'verifiee' : this.statut() === 'en_attente' ? 'en_attente' : 'a_faire');
  readonly types = computed(() => Object.entries(this.etat()?.types ?? {}).map(([code, libelle]) => ({ code, libelle })));
  readonly libelleType = computed(() => {
    const v = this.etat()?.verification;
    return v ? (this.etat()!.types[v.type_piece] ?? v.type_piece) : '';
  });
  /** Formulaire visible : première fois, ou après un refus */
  readonly formulaireOuvert = computed(() => !this.chargement() && !this.sansProfil() && (this.statut() === null || this.statut() === 'refusee'));
  readonly telephoneValide = computed(() => /^\+?[0-9 ]{8,20}$/.test(this.telephone().trim()));
  readonly pret = computed(() => !!this.typePiece() && !!this.pieces().recto
    && (!this.etat()?.telephone_requis || this.telephoneValide()));

  ngOnInit(): void {
    this.charger();
  }

  /** « Faire vérifier mon identité » depuis le formulaire de mission */
  allerIdentite(): void {
    if (typeof document === 'undefined') return;
    const cible = document.getElementById('envoi-identite');
    cible?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    (cible?.querySelector('select, input') as HTMLElement | null)?.focus({ preventScroll: true });
  }

  ngOnDestroy(): void {
    this.envoiEnCours?.unsubscribe();
  }

  private charger(): void {
    this.chargement.set(true);
    this.service.etat().subscribe({
      next: (e) => { this.etat.set(e); this.chargement.set(false); },
      error: (err) => {
        this.chargement.set(false);
        this.notifications.erreur(messageErreurApi(err, 'Impossible de charger votre vérification d\'identité.'));
      },
    });
  }

  async choisir(face: Face, evenement: Event): Promise<void> {
    const champ = evenement.target as HTMLInputElement;
    const original = champ.files?.[0];
    champ.value = ''; // permet de choisir à nouveau le même fichier
    if (!original) return;
    const probleme = erreurPiece(original);
    if (probleme) { this.notifications.erreur(probleme); return; }
    this.preparation.set(face);
    const fichier = await reduirePhoto(original);
    this.preparation.set(null);
    this.pieces.update((p) => ({ ...p, [face]: { fichier, origine: original.size } }));
  }

  retirer(face: Face): void {
    this.pieces.update((p) => ({ ...p, [face]: null }));
  }

  taille(octets: number): string {
    return octets < 1024 * 1024 ? `${Math.max(1, Math.round(octets / 1024))} Ko` : `${(octets / 1024 / 1024).toFixed(1)} Mo`;
  }

  envoyer(): void {
    this.tentative.set(true);
    if (!this.pret() || this.progression() !== null) return;
    const { recto, verso } = this.pieces();
    const telephone = this.etat()!.telephone_requis ? this.telephone().trim() : null;
    this.progression.set(0);
    this.envoiEnCours = this.service.envoyer(this.typePiece(), recto!.fichier, verso?.fichier ?? null, telephone).subscribe({
      next: (ev) => {
        const pourcent = pourcentageEnvoi(ev);
        if (pourcent !== null) this.progression.set(pourcent);
        if (ev.type !== HttpEventType.Response) return;
        this.finEnvoi();
        this.notifications.succes(ev.body?.message ?? 'Pièce envoyée.');
        this.pieces.set({ recto: null, verso: null });
        this.tentative.set(false);
        this.etat.update((e) => e && ev.body ? { ...e, verification: ev.body.verification, telephone_requis: false } : e);
      },
      error: (err) => {
        this.finEnvoi();
        // 422 sans détail de champ : le profil (nom, prénom) n'est pas encore rempli
        if (err?.status === 422 && !err?.error?.errors) { this.sansProfil.set(true); return; }
        this.notifications.erreur(messageErreurApi(err, 'L\'envoi a échoué. Vérifiez votre connexion et réessayez.'));
        if (err?.status === 409) this.charger();
      },
    });
  }

  annulerEnvoi(): void {
    this.envoiEnCours?.unsubscribe();
    this.finEnvoi();
  }

  private finEnvoi(): void {
    this.progression.set(null);
    this.envoiEnCours = undefined;
  }
}
