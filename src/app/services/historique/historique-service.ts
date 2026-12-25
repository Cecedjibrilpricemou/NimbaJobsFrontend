import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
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
  /** Lot 5.2 : jours visibles (Gratuit : 90), null = tout l'historique */
  limite_jours: number | null;
  /** Lignes plus anciennes, enregistrées mais visibles avec un Pass */
  lignes_masquees: number;
  /** Absent côté admin */
  export_possible?: boolean;
}

/** Lot 5.2 : contrôle de la chaîne d'empreintes (admin) */
export interface Verification {
  intacte: boolean;
  lignes_verifiees: number;
  premiere_erreur: { id: number; cree_le: string; raison: string } | null;
  verifie_le: string;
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
    return this.http.get<PageHistorique>(`${this.url}/entreprise/me/historique`, { params: this.params(filtres) });
  }

  /** Lot 5.2 : export CSV de la liste filtrée (Pass, un an au plus) */
  exporter(filtres: FiltresHistorique): Observable<HttpResponse<Blob>> {
    const { page: _p, ...sansPage } = filtres;
    return this.http.get(`${this.url}/entreprise/me/historique/export`, { params: this.params(sansPage), responseType: 'blob', observe: 'response' });
  }

  /* ----- Back-office (fiche entreprise) ----- */
  admin(userId: number, filtres: FiltresHistorique): Observable<PageHistorique> {
    return this.http.get<PageHistorique>(`${this.url}/admin/entreprises/${userId}/historique`, { params: this.params(filtres) });
  }

  verifier(userId: number): Observable<Verification> {
    return this.http.get<Verification>(`${this.url}/admin/entreprises/${userId}/historique/verifier`);
  }

  private params(filtres: FiltresHistorique): HttpParams {
    let params = new HttpParams();
    for (const [cle, valeur] of Object.entries(filtres)) {
      if (valeur !== undefined && valeur !== null && valeur !== '') params = params.set(cle, String(valeur));
    }
    return params;
  }
}
