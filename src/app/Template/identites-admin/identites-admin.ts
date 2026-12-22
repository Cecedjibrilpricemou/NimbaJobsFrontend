import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { TPipe } from '../../shared/preferences/traduction';
import { IdentiteAdmin, IdentiteService, StatutIdentite } from '../../services/identite/identite-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { ouvrirFichier } from '../../shared/kyc/kyc-commun';

/** Libellé et badge de chaque statut de vérification */
export const STATUTS_IDENTITE: Record<StatutIdentite, { libelle: string; badge: string; icone: string }> = {
  en_attente: { libelle: 'À vérifier', badge: 'badge-statut badge-attente', icone: 'ri-time-line' },
  verifiee: { libelle: 'Identité vérifiée', badge: 'badge-statut badge-acceptee', icone: 'ri-shield-check-line' },
  refusee: { libelle: 'Pièce refusée', badge: 'badge-statut badge-refusee', icone: 'ri-close-circle-line' },
};

/**
 * Back-office — onglet « Identités » (A3.1, petits boulots).
 * L'admin ouvre la pièce, puis clique « Valider » ou « Refuser » (motif obligatoire).
 */
@Component({
  selector: 'app-identites-admin',
  imports: [TPipe, DatePipe],
  templateUrl: './identites-admin.html',
  styleUrl: './identites-admin.css',
})
export class IdentitesAdmin implements OnInit {
  private service = inject(IdentiteService);
  private notifications = inject(NotificationService);

  readonly STATUTS = STATUTS_IDENTITE;
  readonly FILTRES: { valeur: StatutIdentite | null; libelle: string }[] = [
    { valeur: 'en_attente', libelle: 'À vérifier' },
    { valeur: 'verifiee', libelle: 'Vérifiées' },
    { valeur: 'refusee', libelle: 'Refusées' },
    { valeur: null, libelle: 'Toutes' },
  ];
  readonly filtre = signal<StatutIdentite | null>('en_attente');
  readonly identites = signal<IdentiteAdmin[]>([]);
  readonly chargement = signal(true);
  readonly enCours = signal<number | null>(null);
  readonly refusOuvert = signal<number | null>(null);
  readonly motif = signal('');
  readonly tentativeRefus = signal(false);

  ngOnInit(): void {
    this.filtrer('en_attente');
  }

  filtrer(statut: StatutIdentite | null): void {
    this.filtre.set(statut);
    this.refusOuvert.set(null);
    this.chargement.set(true);
    this.service.liste(statut).subscribe({
      next: (r) => { this.identites.set(r.identites); this.chargement.set(false); },
      error: (e) => {
        this.chargement.set(false);
        this.notifications.erreur(messageErreurApi(e, 'Les pièces d\'identité n\'ont pas pu être chargées.'));
      },
    });
  }

  nom(i: IdentiteAdmin): string {
    const n = [i.personne.prenom, i.personne.nom].filter(Boolean).join(' ');
    return n || i.personne.email || '—';
  }

  lieu(i: IdentiteAdmin): string {
    return [i.personne.ville, i.personne.pays].filter(Boolean).join(', ');
  }

  voir(i: IdentiteAdmin, face: 'recto' | 'verso'): void {
    this.service.piece(i.id, face).subscribe({
      next: (f) => ouvrirFichier(f),
      error: () => this.notifications.erreur('Impossible d\'ouvrir la pièce.'),
    });
  }

  valider(i: IdentiteAdmin): void {
    this.enCours.set(i.id);
    this.service.valider(i.id).subscribe({
      next: (r) => this.decide(i, r.message),
      error: (e) => this.echec(e),
    });
  }

  ouvrirRefus(i: IdentiteAdmin): void {
    this.motif.set('');
    this.tentativeRefus.set(false);
    this.refusOuvert.set(i.id);
  }

  motifValide(): boolean {
    return this.motif().trim().length >= 10;
  }

  refuser(i: IdentiteAdmin): void {
    this.tentativeRefus.set(true);
    if (!this.motifValide()) return;
    this.enCours.set(i.id);
    this.service.refuser(i.id, this.motif().trim()).subscribe({
      next: (r) => this.decide(i, r.message),
      error: (e) => this.echec(e),
    });
  }

  private decide(i: IdentiteAdmin, message: string): void {
    this.enCours.set(null);
    this.refusOuvert.set(null);
    this.notifications.succes(message);
    this.filtrer(this.filtre());
  }

  private echec(e: unknown): void {
    this.enCours.set(null);
    this.notifications.erreur(messageErreurApi(e, 'La décision n\'a pas pu être enregistrée.'));
  }
}
