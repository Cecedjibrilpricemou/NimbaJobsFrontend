import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TypeOffre } from '../../shared/type-offre';

/** Site officiel suivi par la collecte automatique (flux RSS) */
export interface SourceOffre {
  id: number;
  nom: string;
  url: string;
  format: 'rss';
  type_offre: TypeOffre;
  pays: string | null;
  active: boolean;
  collectee_le: string | null;
  dernieres_nouvelles: number;
  derniere_erreur: string | null;
  a_valider: number;
  publiees: number;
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
  statut: StatutAnnonce;
  /** Mots qui ressemblent à une arnaque (null = aucun) */
  signaux: string[] | null;
  offre_id: number | null;
  created_at: string;
  decide_le: string | null;
  source: { id: number; nom: string } | null;
}

export interface ChampsSource {
  nom: string;
  url: string;
  type_offre: TypeOffre;
  pays: string | null;
  active?: boolean;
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

  annonces(statut: StatutAnnonce, page = 1): Observable<{ data: AnnonceCollectee[]; current_page: number; last_page: number; total: number }> {
    return this.http.get<{ data: AnnonceCollectee[]; current_page: number; last_page: number; total: number }>(
      `${this.url}/admin/offres-importees`, { params: { statut, page } });
  }

  publier(id: number, champs: ChampsPublication): Observable<{ message: string; offre_id: number }> {
    return this.http.post<{ message: string; offre_id: number }>(`${this.url}/admin/offres-importees/${id}/publier`, champs);
  }

  rejeter(id: number): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.url}/admin/offres-importees/${id}/rejeter`, {});
  }
}
