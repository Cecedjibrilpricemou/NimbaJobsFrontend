import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ConfigurationApplication } from '../../models/user/user-model';

/** Paramètres > Sécurité : état de l'application d'authentification des admins. */
export interface EtatSecurite {
  application_exigee: boolean;
  moi: { application_configuree: boolean; codes_secours_restants: number };
  admins: { id: number; email: string; application_configuree: boolean; bloque: boolean }[];
}

/** Mot de passe et code de l'application (ou code de secours) de l'admin connecté. */
export interface Confirmation {
  mot_de_passe: string;
  code: string;
}

@Injectable({ providedIn: 'root' })
export class SecuriteAdminService {
  private http = inject(HttpClient);
  private url = `${environment.API_BASE}/admin/securite`;

  etat(): Observable<EtatSecurite> {
    return this.http.get<EtatSecurite>(this.url);
  }

  /** QR code pour configurer sa propre application. */
  preparerMonApplication(mot_de_passe: string): Observable<ConfigurationApplication> {
    return this.http.post<ConfigurationApplication>(`${this.url}/mon-application`, { mot_de_passe });
  }

  /** Active ou désactive l'obligation (emails aux autres admins). */
  modifier(application_exigee: boolean, confirmation: Confirmation): Observable<{ application_exigee: boolean; emails_envoyes: number; codes_secours: string[] | null }> {
    return this.http.put<{ application_exigee: boolean; emails_envoyes: number; codes_secours: string[] | null }>(this.url, { application_exigee, ...confirmation });
  }

  regenererCodesSecours(confirmation: Confirmation): Observable<{ codes_secours: string[] }> {
    return this.http.post<{ codes_secours: string[] }>(`${this.url}/codes-secours`, confirmation);
  }

  reinitialiser(id: number, confirmation: Confirmation): Observable<{ message: string; email_envoye: boolean }> {
    return this.http.post<{ message: string; email_envoye: boolean }>(`${this.url}/admins/${id}/reinitialiser`, confirmation);
  }
}
