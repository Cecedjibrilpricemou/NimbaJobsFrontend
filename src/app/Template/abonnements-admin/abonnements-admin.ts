import { TPipe } from '../../shared/preferences/traduction';
import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  AbonnementAdmin, AbonnementService, DemandePaiement, OngletAdmin, libelleAchat, libelleFormule, montant,
} from '../../services/abonnement/abonnement-service';
import { ParametresService, ParametresSite } from '../../services/parametres/parametres-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';

type Onglet = OngletAdmin | 'tarifs';
type Action = 'refuser' | 'prolonger' | 'arreter';

interface FormTarifs {
  prix_pro_6: string; prix_pro_12: string; prix_entreprise_6: string; prix_entreprise_12: string; prix_cabinet_6: string; prix_cabinet_12: string; prix_plus_3: string; prix_plus_12: string;
  credits_par_mois_pro: string; credits_par_mois_entreprise: string; credits_par_mois_cabinet: string; devise_tarifs: string;
  paiement_orange_money: string; paiement_mtn: string; paiement_titulaire: string;
}

/**
 * Lot 3.1 premium — page admin « Abonnements ».
 *  - Demandes : paiements déclarés à vérifier (valider / refuser avec motif) ;
 *  - Actifs, Expirent bientôt, Terminés : pass des entreprises (prolonger, arrêter) ;
 *  - Tarifs : prix des pass, packs de crédits et numéros de paiement. Depuis le lot tarifs,
 *    c'est une page à part du menu admin (/admin/tarifs), qui réutilise ce composant.
 * Chaque action est inscrite au journal de l'entreprise ; rien n'est supprimé.
 */
@Component({
  selector: 'app-abonnements-admin',
  imports: [TPipe, DatePipe, RouterLink],
  templateUrl: './abonnements-admin.html',
  styleUrl: './abonnements-admin.css',
})
export class AbonnementsAdmin implements OnInit {
  private service = inject(AbonnementService);
  private parametres = inject(ParametresService);
  private notifications = inject(NotificationService);
  private route = inject(ActivatedRoute);

  /** Lot tarifs : vrai sur la page « Tarifs » du menu (sans les onglets des abonnements) */
  readonly pageTarifs = this.route.snapshot.data['page'] === 'tarifs';
  /** Lot tarifs : aucun prix entreprise enregistré, rien ne peut être commandé */
  readonly rienEnVente = this.parametres.rienEnVente;

  readonly libelleAchat = libelleAchat;
  readonly libelleFormule = libelleFormule;
  readonly montant = montant;

  readonly onglet = signal<Onglet>('demandes');
  readonly compteurs = signal<Record<'demandes' | 'actifs' | 'bientot', number> | null>(null);
  readonly demandes = signal<DemandePaiement[]>([]);
  readonly pass = signal<AbonnementAdmin[]>([]);
  readonly chargement = signal(true);
  readonly enCours = signal<string | null>(null);
  /** Formulaire ouvert : refuser une demande, prolonger ou arrêter un pass */
  readonly formulaire = signal<{ action: Action; id: number } | null>(null);
  readonly motif = signal('');
  readonly jours = signal(30);

  readonly tarifs = signal<FormTarifs | null>(null);
  readonly packs = signal<{ credits: string; prix: string }[]>([]);

  ngOnInit(): void {
    this.ouvrir(this.pageTarifs ? 'tarifs' : 'demandes');
  }

  ouvrir(onglet: Onglet): void {
    this.onglet.set(onglet);
    this.formulaire.set(null);
    if (onglet === 'tarifs') {
      this.remplirTarifs(this.parametres.p());
      this.chargement.set(false);
      return;
    }
    this.chargement.set(true);
    this.service.liste(onglet).subscribe({
      next: (r) => {
        this.compteurs.set(r.compteurs);
        if (onglet === 'demandes') this.demandes.set(r.lignes as DemandePaiement[]);
        else this.pass.set(r.lignes as AbonnementAdmin[]);
        this.chargement.set(false);
      },
      error: (e) => {
        this.chargement.set(false);
        this.notifications.erreur(messageErreurApi(e, 'La liste n’a pas pu être chargée.'));
      },
    });
  }

  ouvrirFormulaire(action: Action, id: number): void {
    this.motif.set('');
    this.jours.set(30);
    this.formulaire.set({ action, id });
  }

  formulaireOuvert(action: Action, id: number): boolean {
    const f = this.formulaire();
    return !!f && f.action === action && f.id === id;
  }

  motifValide(): boolean {
    return this.motif().trim().length >= 5;
  }

  /** Statut d'un pass dans la liste */
  etatPass(a: AbonnementAdmin): { libelle: string; badge: string } {
    if (a.statut === 'arrete') return { libelle: 'Arrêté', badge: 'badge-statut badge-refusee' };
    if (a.statut === 'remplace') return { libelle: 'Remplacé', badge: 'badge-statut badge-entretien' };
    if (new Date(a.fin_le) <= new Date()) return { libelle: 'Terminé', badge: 'badge-statut badge-entretien' };
    if (new Date(a.debut_le) > new Date()) return { libelle: 'À venir', badge: 'badge-statut badge-vue' };
    return { libelle: 'Actif', badge: 'badge-statut badge-acceptee' };
  }

  valider(d: DemandePaiement): void {
    this.executer(`valider-${d.id}`, this.service.valider(d.id), () => this.retirerDemande(d.id));
  }

  refuser(d: DemandePaiement): void {
    if (!this.motifValide()) return;
    this.executer(`refuser-${d.id}`, this.service.refuser(d.id, this.motif().trim()), () => this.retirerDemande(d.id));
  }

  prolonger(a: AbonnementAdmin): void {
    const jours = Math.round(this.jours());
    if (!this.motifValide() || !(jours >= 1 && jours <= 366)) return;
    this.executer(`prolonger-${a.id}`, this.service.prolonger(a.id, jours, this.motif().trim()), () => this.ouvrir(this.onglet()));
  }

  arreter(a: AbonnementAdmin): void {
    if (!this.motifValide()) return;
    this.executer(`arreter-${a.id}`, this.service.arreter(a.id, this.motif().trim()), () => this.ouvrir(this.onglet()));
  }

  private retirerDemande(id: number): void {
    this.demandes.update((l) => l.filter((d) => d.id !== id));
    this.service.liste('demandes').subscribe({ next: (r) => this.compteurs.set(r.compteurs) });
  }

  private executer(cle: string, requete: ReturnType<AbonnementService['valider']>, apres: () => void): void {
    this.enCours.set(cle);
    requete.subscribe({
      next: (r) => {
        this.enCours.set(null);
        this.formulaire.set(null);
        this.notifications.succes(r.message);
        apres();
      },
      error: (e) => {
        this.enCours.set(null);
        this.notifications.erreur(messageErreurApi(e, 'L’action n’a pas pu être enregistrée.'));
      },
    });
  }

  /* ---------- Tarifs ---------- */

  private remplirTarifs(p: ParametresSite): void {
    const texte = (v: unknown) => (v === null || v === undefined ? '' : String(v));
    this.tarifs.set({
      prix_pro_6: texte(p.prix_pro_6), prix_pro_12: texte(p.prix_pro_12),
      prix_entreprise_6: texte(p.prix_entreprise_6), prix_entreprise_12: texte(p.prix_entreprise_12),
      prix_cabinet_6: texte(p.prix_cabinet_6), prix_cabinet_12: texte(p.prix_cabinet_12),
      prix_plus_3: texte(p.prix_plus_3), prix_plus_12: texte(p.prix_plus_12),
      credits_par_mois_pro: texte(p.credits_par_mois_pro ?? 2), credits_par_mois_entreprise: texte(p.credits_par_mois_entreprise ?? 6),
      credits_par_mois_cabinet: texte(p.credits_par_mois_cabinet ?? 10),
      devise_tarifs: texte(p.devise_tarifs ?? 'GNF'),
      paiement_orange_money: texte(p.paiement_orange_money), paiement_mtn: texte(p.paiement_mtn), paiement_titulaire: texte(p.paiement_titulaire),
    });
    this.packs.set((p.packs_credits ?? []).map((k) => ({ credits: String(k.credits), prix: String(k.prix) })));
  }

  champ(cle: keyof FormTarifs, valeur: string): void {
    this.tarifs.update((t) => t && { ...t, [cle]: valeur });
  }

  champPack(i: number, cle: 'credits' | 'prix', valeur: string): void {
    this.packs.update((l) => l.map((k, j) => (j === i ? { ...k, [cle]: valeur } : k)));
  }

  ajouterPack(): void {
    this.packs.update((l) => [...l, { credits: '', prix: '' }]);
  }

  retirerPack(i: number): void {
    this.packs.update((l) => l.filter((_, j) => j !== i));
  }

  enregistrerTarifs(): void {
    const t = this.tarifs();
    if (!t) return;
    const nombre = (v: string) => (v.trim() === '' ? null : Number(v.replace(/\s/g, '')));
    const packs = this.packs().filter((k) => k.credits.trim() || k.prix.trim()).map((k) => ({ credits: Number(k.credits), prix: Number(k.prix.replace(/\s/g, '')) }));
    if (packs.some((k) => !Number.isInteger(k.credits) || k.credits < 1 || !Number.isInteger(k.prix) || k.prix < 0)) {
      this.notifications.erreur('Chaque pack doit avoir un nombre de crédits (1 au moins) et un prix.');
      return;
    }
    const valeurs: Partial<ParametresSite> = {
      prix_pro_6: nombre(t.prix_pro_6), prix_pro_12: nombre(t.prix_pro_12),
      prix_entreprise_6: nombre(t.prix_entreprise_6), prix_entreprise_12: nombre(t.prix_entreprise_12),
      prix_cabinet_6: nombre(t.prix_cabinet_6), prix_cabinet_12: nombre(t.prix_cabinet_12),
      prix_plus_3: nombre(t.prix_plus_3), prix_plus_12: nombre(t.prix_plus_12),
      packs_credits: packs,
      credits_par_mois_pro: nombre(t.credits_par_mois_pro) ?? 0, credits_par_mois_entreprise: nombre(t.credits_par_mois_entreprise) ?? 0,
      credits_par_mois_cabinet: nombre(t.credits_par_mois_cabinet) ?? 0,
      devise_tarifs: t.devise_tarifs.trim().toUpperCase(),
      paiement_orange_money: t.paiement_orange_money.trim() || null, paiement_mtn: t.paiement_mtn.trim() || null,
      paiement_titulaire: t.paiement_titulaire.trim() || null,
    };
    this.enCours.set('tarifs');
    this.parametres.enregistrer(valeurs).subscribe({
      next: (p) => {
        this.enCours.set(null);
        this.remplirTarifs(p);
        this.notifications.succes('Tarifs enregistrés.');
      },
      error: (e) => {
        this.enCours.set(null);
        this.notifications.erreur(messageErreurApi(e, 'Les tarifs n’ont pas pu être enregistrés.'));
      },
    });
  }
}
