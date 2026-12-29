import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Candidature faite sur le site de l'organisme, déclarée par le candidat */
export interface CandidatureExterne {
  id: number;
  le: string;
  offre: {
    id: number; titre: string; type: string | null; organisme: string | null;
    lien_candidature: string | null; date_limite: string | null; visible: boolean;
  } | null;
}

export type PeriodeOffresExternes = '30' | '90' | '365' | 'tout';

export interface StatistiquesOffresExternes {
  periode: PeriodeOffresExternes;
  clics: number;
  comptes_crees: number;
  candidatures_declarees: number;
  offres: { id: number; titre: string; type: string | null; organisme: string | null; clics: number; comptes_crees: number; candidatures_declarees: number }[];
}

/** Offres où l'on postule sur le site de l'organisme : clics, « J'ai postulé », statistiques admin */
@Injectable({ providedIn: 'root' })
export class OffresExternesService {
  private http = inject(HttpClient);
  private url = environment.API_BASE;

  /** Public : clic vers le site de l'organisme (erreurs ignorées par l'appelant) */
  signalerClic(offreId: number | string): Observable<void> {
    return this.http.post<void>(`${this.url}/public/offres/${offreId}/clic-externe`, {});
  }

  mesCandidatures(): Observable<CandidatureExterne[]> {
    return this.http.get<CandidatureExterne[]>(`${this.url}/candidatures-externes`);
  }

  declarer(offreId: number | string): Observable<{ message: string; candidature: CandidatureExterne }> {
    return this.http.post<{ message: string; candidature: CandidatureExterne }>(`${this.url}/offres/${offreId}/postule-ailleurs`, {});
  }

  retirer(offreId: number | string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.url}/offres/${offreId}/postule-ailleurs`);
  }

  statistiques(periode: PeriodeOffresExternes): Observable<StatistiquesOffresExternes> {
    return this.http.get<StatistiquesOffresExternes>(`${this.url}/admin/offres-externes`, { params: { periode } });
  }
}
