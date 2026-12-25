import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface LigneHistorique {
  id: number;
  cree_le: string;
  categorie: string;
  action: string;
  libelle: string;
  objet: string | null;
  details: Record<string, unknown> | null;
  auteur: { type: 'proprietaire' | 'membre' | 'admin' | 'systeme'; nom: string | null; email: string | null; role: string | null };
}

export interface PageHistorique {
  lignes: LigneHistorique[];
  page: number;
  pages: number;
  total: number;
  par_page: number;
  personnes: { valeur: string; libelle: string }[];
  types: { valeur: string; libelle: string }[];
}

export interface FiltresHistorique {
  personne?: string;
  type?: string;
  du?: string;
  au?: string;
  recherche?: string;
  page?: number;
}

/** Lot 5.1 : historique d'activité de l'entreprise (lecture seule) */
@Injectable({ providedIn: 'root' })
export class HistoriqueService {
  private http = inject(HttpClient);
  private url = environment.API_BASE;

  liste(filtres: FiltresHistorique): Observable<PageHistorique> {
    let params = new HttpParams();
    for (const [cle, valeur] of Object.entries(filtres)) {
      if (valeur !== undefined && valeur !== null && valeur !== '') params = params.set(cle, String(valeur));
    }
    return this.http.get<PageHistorique>(`${this.url}/entreprise/me/historique`, { params });
  }
}
