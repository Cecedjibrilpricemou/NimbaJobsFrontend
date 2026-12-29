import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TypeOffre } from '../../shared/type-offre';

/** rss : flux lu tel quel ; page : page web lue par l'IA */
export type FormatSource = 'rss' | 'page';

/** Site officiel suivi par la collecte automatique */
export interface SourceOffre {
  id: number;
  nom: string;
  url: string;
  format: FormatSource;
  type_offre: TypeOffre;
  pays: string | null;
  active: boolean;
  /** Annonces pas en français traduites et résumées par l'IA (flux RSS) */
  traduire: boolean;
  /** Publiée sans validation si l'annonce est complète et sûre */
  publier_auto: boolean;
  collectee_le: string | null;
  dernieres_nouvelles: number;
  derniere_erreur: string | null;
  a_valider: number;
  publiees: number;
  /** Chiffres des 30 derniers jours */
  stats: StatsSource | null;
}

export interface StatsSource {
  lues: number;
  publiees: number;
  rejetees: number;
  vues: number;
  clics: number;
  liens_morts: number;
  cout_ia: number;
  /** Plus de 80 % de rejets sur au moins 20 décisions */
  alerte_rejets: boolean;
}

/** Offre reprise retirée du site (lien mort ou retrait par l'admin) */
export interface OffreRetiree {
  id: number;
  titre: string;
  organisme: string | null;
  type: TypeOffre;
  pays: string | null;
  lien: string;
  raison: 'lien_mort' | 'admin';
  retiree_le: string | null;
  source: { id: number; nom: string } | null;
}

export type StatutAnnonce = 'a_valider' | 'publiee' | 'rejetee';

/** Annonce lue sur une source, en attente de la décision de l'admin */
export interface AnnonceCollectee {
  id: number;
  lien: string;
  titre: string;
  organisme: string | null;
  type: TypeOffre;
  pays: string | null;
  location: string | null;
  date_limite: string | null;
  resume: string | null;
  /** Ce que couvre une bourse (lu par l'IA) */
  couverture: string[] | null;
  /** Traduction par l'IA d'une annonce de flux (null : rien à traduire) */
  traduction: 'a_faire' | 'en_cours' | 'faite' | 'echec' | null;
  statut: StatutAnnonce;
  publiee_auto: boolean;
  /** Mots qui ressemblent à une arnaque (null = aucun) */
  signaux: string[] | null;
  offre_id: number | null;
  created_at: string;
  decide_le: string | null;
  source: { id: number; nom: string } | null;
}

export interface ChampsSource {
  nom: string;
  format: FormatSource;
  url: string;
  type_offre: TypeOffre;
  pays: string | null;
  active?: boolean;
  traduire?: boolean;
  publier_auto?: boolean;
}

/** Lecture par l'IA : réglages et dépenses */
export interface ReglagesIa {
  modele: string;
  limite_jour: number;
  budget_mois: number;
  /** Point du matin par email aux admins */
  resume_email?: boolean;
}

export interface EtatIa extends ReglagesIa {
  cle_presente: boolean;
  modeles: string[];
  lectures_jour: number;
  lectures_mois: number;
  cout_mois: number;
  budget_restant: number;
  en_cours: number;
}

export interface ChampsPublication {
  titre: string;
  organisme: string;
  type: TypeOffre;
  pays: string;
  location: string | null;
  date_limite: string | null;
  resume: string;
}

/** Admin : sources officielles et annonces collectées à valider */
@Injectable({ providedIn: 'root' })
export class CollecteOffresService {
  private http = inject(HttpClient);
  private url = environment.API_BASE;

  sources(): Observable<{ sources: SourceOffre[] }> {
    return this.http.get<{ sources: SourceOffre[] }>(`${this.url}/admin/sources-offres`);
  }

  creerSource(champs: ChampsSource): Observable<{ message: string; source: SourceOffre }> {
    return this.http.post<{ message: string; source: SourceOffre }>(`${this.url}/admin/sources-offres`, champs);
  }

  modifierSource(id: number, champs: ChampsSource): Observable<{ message: string; source: SourceOffre }> {
    return this.http.put<{ message: string; source: SourceOffre }>(`${this.url}/admin/sources-offres/${id}`, champs);
  }

  supprimerSource(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.url}/admin/sources-offres/${id}`);
  }

  collecter(id: number): Observable<{ message: string; nouvelles: number }> {
    return this.http.post<{ message: string; nouvelles: number }>(`${this.url}/admin/sources-offres/${id}/collecter`, {});
  }

  etatIa(): Observable<EtatIa> {
    return this.http.get<EtatIa>(`${this.url}/admin/collecte-ia`);
  }

  reglerIa(reglages: ReglagesIa): Observable<EtatIa & { message: string }> {
    return this.http.put<EtatIa & { message: string }>(`${this.url}/admin/collecte-ia`, reglages);
  }

  annonces(statut: StatutAnnonce, page = 1): Observable<{ data: AnnonceCollectee[]; current_page: number; last_page: number; total: number }> {
    return this.http.get<{ data: AnnonceCollectee[]; current_page: number; last_page: number; total: number }>(
      `${this.url}/admin/offres-importees`, { params: { statut, page } });
  }

  publier(id: number, champs: ChampsPublication): Observable<{ message: string; offre_id: number }> {
    return this.http.post<{ message: string; offre_id: number }>(`${this.url}/admin/offres-importees/${id}/publier`, champs);
  }

  retirer(id: number): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.url}/admin/offres-importees/${id}/retirer`, {});
  }

  retirees(page = 1): Observable<{ data: OffreRetiree[]; current_page: number; last_page: number; total: number }> {
    return this.http.get<{ data: OffreRetiree[]; current_page: number; last_page: number; total: number }>(
      `${this.url}/admin/offres-collectees/retirees`, { params: { page } });
  }

  remettre(id: number): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.url}/admin/offres-collectees/${id}/remettre`, {});
  }

  rejeter(id: number): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.url}/admin/offres-importees/${id}/rejeter`, {});
  }
}
