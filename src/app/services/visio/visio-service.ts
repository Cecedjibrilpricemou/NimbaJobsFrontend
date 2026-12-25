import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Lot 6.3 : informations de la salle de visio d'un entretien */
export interface InfosVisio {
  candidature_id: number;
  role: 'candidat' | 'recruteur';
  offre: { id: number; titre: string };
  entreprise: string | null;
  candidat: string | null;
  /** Téléphone de la personne candidate (recruteur seulement), pour « Passer au téléphone » */
  telephone: string | null;
  date_entretien: string;
  duree_entretien: number;
  ouvre_le: string;
  ferme_le: string;
  etat: 'trop_tot' | 'ouverte' | 'terminee';
  disponible: boolean;
}

export interface JetonVisio {
  url: string;
  jeton: string;
  salle: string;
}

@Injectable({ providedIn: 'root' })
export class VisioService {
  private http = inject(HttpClient);
  private url = environment.API_BASE;

  infos(candidatureId: string | number): Observable<InfosVisio> {
    return this.http.get<InfosVisio>(`${this.url}/candidature/${candidatureId}/visio`);
  }

  jeton(candidatureId: string | number): Observable<JetonVisio> {
    return this.http.post<JetonVisio>(`${this.url}/candidature/${candidatureId}/visio/jeton`, {});
  }
}
