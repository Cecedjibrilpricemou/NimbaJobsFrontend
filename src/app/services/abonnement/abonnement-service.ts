import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { OffreModel } from '../../models/offre/offre-model';

export type Formule = 'gratuit' | 'pro' | 'entreprise' | 'cabinet';
export type StatutDemande = 'a_payer' | 'a_verifier' | 'validee' | 'refusee' | 'annulee';
export type Operateur = 'orange' | 'mtn';

export interface ResumeAbonnement {
  id: number;
  formule: Formule;
  debut_le: string;
  fin_le: string;
  jours_restants: number;
}

export interface DemandePaiement {
  id: number;
  objet: 'pass' | 'credits';
  formule: Formule | null;
  duree_mois: number | null;
  credits: number | null;
  montant: number;
  devise: string;
  reference: string;
  operateur: Operateur | null;
  numero_transaction: string | null;
  statut: StatutDemande;
  motif_refus: string | null;
  declaree_le: string | null;
  traitee_le: string | null;
  created_at: string;
  nom_entreprise?: string;
  entreprise?: { id: number; user_id: number } | null;
}

export interface Paiement {
  orange_money: string | null;
  mtn: string | null;
  titulaire: string | null;
}

export interface Tarifs {
  pass: { formule: Formule; mois: number; prix: number; credits_inclus: number }[];
  packs: { credits: number; prix: number }[];
  devise: string;
  limite_gratuite: number;
  validite_credits_mois: number;
  paiement: Paiement;
}

/** État premium d'une entreprise (lot 3.1) */
export interface EtatPremium {
  formule: Formule;
  abonnement: ResumeAbonnement | null;
  prochain: ResumeAbonnement | null;
  credits: { solde: number; lots: { restant: number; expire_le: string; origine: 'achat' | 'offert' | 'pass' | 'rendu' }[] };
  offres_ouvertes: number;
  limite_gratuite: number;
  demandes: DemandePaiement[];
}

/** Un pass dans la liste admin */
export interface AbonnementAdmin {
  id: number;
  formule: Formule;
  debut_le: string;
  fin_le: string;
  statut: 'actif' | 'arrete' | 'remplace';
  origine: 'paiement' | 'offert';
  motif: string | null;
  motif_arret: string | null;
  entreprise: { id: number; user_id: number; nom_entreprise: string } | null;
}

export interface EntreeJournal {
  id: number;
  action: string;
  details: Record<string, unknown> | null;
  created_at: string;
  auteur: { id: number; email: string } | null;
}

export type OngletAdmin = 'demandes' | 'actifs' | 'bientot' | 'termines';

/** Lot 3.2 : places « À la une » sur le site et solde de l'entreprise */
export interface PlacesALaUne {
  places_max: number;
  places_prises: number;
  prochaine_place_le: string | null;
  credits: number;
  jours: number;
  solde_credits: number;
}

/** Libellé lisible d'un achat : « Pass Pro, 12 mois » ou « 5 crédits » */
export function libelleAchat(d: { objet: string; formule: string | null; duree_mois: number | null; credits: number | null }): string {
  return d.objet === 'pass' ? `${libelleFormule(d.formule)}, ${d.duree_mois} mois` : `${d.credits} crédits`;
}

export function libelleFormule(f: string | null): string {
  return f === 'pro' ? 'Pass Pro' : f === 'entreprise' ? 'Pass Entreprise' : f === 'cabinet' ? 'Pass Cabinet' : 'Gratuit';
}

/** Montant lisible : 150 000 GNF */
export function montant(valeur: number, devise: string): string {
  return `${new Intl.NumberFormat('fr-FR').format(valeur).replace(/\u202f|\u00a0/g, ' ')} ${devise}`;
}

/**
 * Lot 3.1 premium : offres gratuites limitées, crédits et pass payés par
 * Orange Money ou MTN, vérifiés et activés par l'équipe.
 */
@Injectable({ providedIn: 'root' })
export class AbonnementService {
  private http = inject(HttpClient);
  private urlbase = environment.API_BASE;

  /* ----- Entreprise ----- */
  etat(): Observable<EtatPremium & { tarifs: Tarifs }> {
    return this.http.get<EtatPremium & { tarifs: Tarifs }>(`${this.urlbase}/entreprise/me/abonnement`);
  }

  demander(choix: { objet: 'pass'; formule: Formule; duree_mois: number } | { objet: 'credits'; credits: number }): Observable<{ message: string; demande: DemandePaiement; paiement: Paiement }> {
    return this.http.post<{ message: string; demande: DemandePaiement; paiement: Paiement }>(`${this.urlbase}/entreprise/me/demandes`, choix);
  }

  declarer(id: number, operateur: Operateur, numero_transaction: string): Observable<{ message: string; demande: DemandePaiement }> {
    return this.http.post<{ message: string; demande: DemandePaiement }>(`${this.urlbase}/entreprise/me/demandes/${id}/paiement`, { operateur, numero_transaction });
  }

  annuler(id: number): Observable<{ message: string; demande: DemandePaiement }> {
    return this.http.post<{ message: string; demande: DemandePaiement }>(`${this.urlbase}/entreprise/me/demandes/${id}/annuler`, {});
  }

  /* ----- Lot 3.2 : mise en avant « À la une » ----- */
  placesALaUne(): Observable<PlacesALaUne> {
    return this.http.get<PlacesALaUne>(`${this.urlbase}/entreprise/me/a-la-une`);
  }

  mettreALaUne(offreId: number | string): Observable<{ message: string; offre: OffreModel; places_prises: number; prochaine_place_le: string | null; solde_credits: number }> {
    return this.http.post<{ message: string; offre: OffreModel; places_prises: number; prochaine_place_le: string | null; solde_credits: number }>(`${this.urlbase}/entreprise/me/offres/${offreId}/a-la-une`, {});
  }

  retirerDeLaUne(offreId: number | string, motif: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.urlbase}/admin/offres/${offreId}/retirer-une`, { motif });
  }

  /* ----- Admin ----- */
  liste(onglet: OngletAdmin): Observable<{ onglet: OngletAdmin; compteurs: Record<'demandes' | 'actifs' | 'bientot', number>; lignes: (DemandePaiement | AbonnementAdmin)[] }> {
    return this.http.get<{ onglet: OngletAdmin; compteurs: Record<'demandes' | 'actifs' | 'bientot', number>; lignes: (DemandePaiement | AbonnementAdmin)[] }>(`${this.urlbase}/admin/abonnements`, { params: { onglet } });
  }

  valider(id: number): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.urlbase}/admin/demandes/${id}/valider`, {});
  }

  refuser(id: number, motif: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.urlbase}/admin/demandes/${id}/refuser`, { motif });
  }

  prolonger(id: number, jours: number, motif: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.urlbase}/admin/abonnements/${id}/prolonger`, { jours, motif });
  }

  arreter(id: number, motif: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.urlbase}/admin/abonnements/${id}/arreter`, { motif });
  }

  entreprise(userId: number): Observable<EtatPremium & { entreprise: { id: number; nom_entreprise: string; statut: string }; journal: EntreeJournal[]; tarifs: Tarifs }> {
    return this.http.get<EtatPremium & { entreprise: { id: number; nom_entreprise: string; statut: string }; journal: EntreeJournal[]; tarifs: Tarifs }>(`${this.urlbase}/admin/entreprises/${userId}/abonnement`);
  }

  offrirPass(userId: number, formule: Formule, mois: number, motif: string): Observable<{ message: string } & EtatPremium> {
    return this.http.post<{ message: string } & EtatPremium>(`${this.urlbase}/admin/entreprises/${userId}/pass`, { formule, mois, motif });
  }

  offrirCredits(userId: number, quantite: number, motif: string): Observable<{ message: string } & EtatPremium> {
    return this.http.post<{ message: string } & EtatPremium>(`${this.urlbase}/admin/entreprises/${userId}/credits`, { quantite, motif });
  }
}
