import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  AbonnementService, DemandePaiement, EtatPremium, Formule, Operateur, Tarifs, libelleAchat, libelleFormule, montant,
} from '../../services/abonnement/abonnement-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';

const STATUTS: Record<string, { libelle: string; badge: string; icone: string }> = {
  a_payer: { libelle: 'À payer', badge: 'badge-statut badge-attente', icone: 'ri-wallet-3-line' },
  a_verifier: { libelle: 'Paiement en vérification', badge: 'badge-statut badge-vue', icone: 'ri-time-line' },
  validee: { libelle: 'Activée', badge: 'badge-statut badge-acceptee', icone: 'ri-checkbox-circle-line' },
  refusee: { libelle: 'Refusée', badge: 'badge-statut badge-refusee', icone: 'ri-close-circle-line' },
  annulee: { libelle: 'Annulée', badge: 'badge-statut badge-entretien', icone: 'ri-forbid-line' },
};

/**
 * Lot 3.1 premium — page entreprise « Mon abonnement ».
 * Formule en cours, crédits, offres ouvertes, choix d'un pass ou d'un pack
 * et paiement par Orange Money ou MTN (vérifié puis activé par l'équipe).
 */
@Component({
  selector: 'app-abonnement-entreprise',
  imports: [TPipe, DatePipe, RouterLink],
  templateUrl: './abonnement-entreprise.html',
  styleUrl: './abonnement-entreprise.css',
})
export class AbonnementEntreprise implements OnInit {
  private service = inject(AbonnementService);
  private notifications = inject(NotificationService);

  readonly libelleAchat = libelleAchat;
  readonly libelleFormule = libelleFormule;
  readonly montant = montant;
  readonly STATUTS = STATUTS;
  readonly FORMULES: { valeur: Exclude<Formule, 'gratuit'>; icone: string; texte: string }[] = [
    { valeur: 'pro', icone: 'ri-briefcase-4-line', texte: 'Pour recruter souvent' },
    { valeur: 'entreprise', icone: 'ri-building-2-line', texte: 'Pour les grandes équipes de recrutement' },
    // Lot C4 : proposé seulement aux comptes cabinet (l'API ne renvoie pas ce pass aux autres)
    { valeur: 'cabinet', icone: 'ri-team-line', texte: 'Pour les cabinets qui recrutent pour leurs clients' },
  ];

  readonly chargement = signal(true);
  readonly etat = signal<EtatPremium | null>(null);
  readonly tarifs = signal<Tarifs | null>(null);
  readonly enCours = signal<string | null>(null);
  /** Formulaire « J'ai payé » : opérateur et numéro par demande */
  readonly operateur = signal<Partial<Record<number, Operateur>>>({});
  readonly numero = signal<Partial<Record<number, string>>>({});

  readonly illimite = computed(() => this.etat()?.formule !== 'gratuit');
  readonly ouvertes = computed(() => this.demandes().filter((d) => d.statut === 'a_payer' || d.statut === 'a_verifier'));
  readonly demandes = computed(() => this.etat()?.demandes ?? []);
  readonly aDesTarifs = computed(() => !!this.tarifs() && (this.tarifs()!.pass.length > 0 || this.tarifs()!.packs.length > 0));
  readonly aDesNumeros = computed(() => !!(this.tarifs()?.paiement.orange_money || this.tarifs()?.paiement.mtn));

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.service.etat().subscribe({
      next: (r) => {
        const { tarifs, ...etat } = r;
        this.etat.set(etat);
        this.tarifs.set(tarifs);
        this.chargement.set(false);
      },
      error: (e) => {
        this.chargement.set(false);
        this.notifications.erreur(messageErreurApi(e, 'Votre abonnement n’a pas pu être chargé.'));
      },
    });
  }

  passDe(formule: Formule) {
    return (this.tarifs()?.pass ?? []).filter((p) => p.formule === formule);
  }

  /** Économie du pass 12 mois par rapport à deux pass de 6 mois */
  economie(formule: Formule): number | null {
    const six = this.passDe(formule).find((p) => p.mois === 6);
    const douze = this.passDe(formule).find((p) => p.mois === 12);
    return six && douze && douze.prix < six.prix * 2 ? six.prix * 2 - douze.prix : null;
  }

  choisirPass(formule: Formule, mois: number): void {
    this.envoyer(`pass-${formule}-${mois}`, { objet: 'pass', formule, duree_mois: mois });
  }

  choisirPack(credits: number): void {
    this.envoyer(`pack-${credits}`, { objet: 'credits', credits });
  }

  private envoyer(cle: string, choix: Parameters<AbonnementService['demander']>[0]): void {
    this.enCours.set(cle);
    this.service.demander(choix).subscribe({
      next: (r) => {
        this.enCours.set(null);
        this.notifications.succes(r.message);
        this.etat.update((e) => e && { ...e, demandes: [r.demande, ...e.demandes] });
        setTimeout(() => document.getElementById(`demande-${r.demande.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      },
      error: (e) => {
        this.enCours.set(null);
        this.notifications.erreur(messageErreurApi(e, 'La demande n’a pas pu être créée.'));
      },
    });
  }

  choisirOperateur(id: number, operateur: Operateur): void {
    this.operateur.update((o) => ({ ...o, [id]: operateur }));
  }

  saisirNumero(id: number, valeur: string): void {
    this.numero.update((n) => ({ ...n, [id]: valeur }));
  }

  numeroValide(id: number): boolean {
    return /^[A-Za-z0-9.\-]{4,60}$/.test((this.numero()[id] ?? '').trim());
  }

  declarer(d: DemandePaiement): void {
    const operateur = this.operateur()[d.id];
    const numero = (this.numero()[d.id] ?? '').trim();
    if (!operateur || !this.numeroValide(d.id)) return;
    this.enCours.set(`declarer-${d.id}`);
    this.service.declarer(d.id, operateur, numero).subscribe({
      next: (r) => {
        this.enCours.set(null);
        this.notifications.succes(r.message);
        this.remplacer(r.demande);
      },
      error: (e) => {
        this.enCours.set(null);
        this.notifications.erreur(messageErreurApi(e, 'Le paiement n’a pas pu être déclaré.'));
      },
    });
  }

  annuler(d: DemandePaiement): void {
    this.enCours.set(`annuler-${d.id}`);
    this.service.annuler(d.id).subscribe({
      next: (r) => {
        this.enCours.set(null);
        this.notifications.succes(r.message);
        this.remplacer(r.demande);
      },
      error: (e) => {
        this.enCours.set(null);
        this.notifications.erreur(messageErreurApi(e, 'La demande n’a pas pu être annulée.'));
      },
    });
  }

  private remplacer(demande: DemandePaiement): void {
    this.etat.update((e) => e && { ...e, demandes: e.demandes.map((x) => (x.id === demande.id ? { ...x, ...demande } : x)) });
  }
}
