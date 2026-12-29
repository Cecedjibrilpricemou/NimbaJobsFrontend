import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ProfilUtilisateur, UserModel } from '../../models/user/user-model'; // People, Peoples,
import { map, Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../Auth/auth-service';

@Injectable({
  providedIn: 'root'
})
export class UserService {
  private urlbase = environment.API_BASE
  // Injection du HttpClient qui nous permet de contacter l'api
  private httpClient = inject(HttpClient)
  private authservice = inject(AuthService)
  private getAuthHeaders(): HttpHeaders {
    const { token_key } = this.authservice.getToken();
    return new HttpHeaders({
      Authorization: `Bearer ${token_key}`
    });
  }



  getListeUsers(): Observable<UserModel[]> {
    return this.httpClient.get<UserModel[]>(`${this.urlbase}/listeuser`)
  }

  /** Admin : supprimer un compte (profil, offres, candidatures et CV compris). */
  supprimerUtilisateur(id: string | number): Observable<{ message: string }> {
    return this.httpClient.delete<{ message: string }>(`${this.urlbase}/users/${id}`);
  }

  /** Lot A3.2 : bloquer (motif obligatoire) puis débloquer un compte candidat */
  bloquerCandidat(id: string | number, motif: string): Observable<{ message: string; bloque_le: string; motif_blocage: string }> {
    return this.httpClient.put<{ message: string; bloque_le: string; motif_blocage: string }>(`${this.urlbase}/admin/candidats/${id}/bloquer`, { motif });
  }

  debloquerCandidat(id: string | number): Observable<{ message: string }> {
    return this.httpClient.put<{ message: string }>(`${this.urlbase}/admin/candidats/${id}/debloquer`, {});
  }

  getProfil(): Observable<ProfilUtilisateur> {
    const headers = this.getAuthHeaders();
    return this.httpClient.get<ProfilUtilisateur>(`${this.urlbase}/profile`, { headers });
  }

  updateProfil(data: Partial<ProfilUtilisateur>): Observable<{ message: string; profile: ProfilUtilisateur }> {
    const headers = this.getAuthHeaders();
    return this.httpClient.put<{ message: string; profile: ProfilUtilisateur }>(`${this.urlbase}/profile`, data, { headers });
  }

  // ---------- Priorité 2 : CV enregistré une fois, réutilisé à chaque candidature ----------
  // (le token est ajouté par l'intercepteur)
  envoyerCvProfil(fichier: File): Observable<{ message: string; profile: ProfilUtilisateur }> {
    const donnees = new FormData();
    donnees.append('cv', fichier);
    return this.httpClient.post<{ message: string; profile: ProfilUtilisateur }>(`${this.urlbase}/profile/cv`, donnees);
  }

  telechargerCvProfil(): Observable<Blob> {
    return this.httpClient.get(`${this.urlbase}/profile/cv`, { responseType: 'blob' });
  }

  supprimerCvProfil(): Observable<{ message: string }> {
    return this.httpClient.delete<{ message: string }>(`${this.urlbase}/profile/cv`);
  }

  // ---------- Lettre de motivation type, réutilisable comme le CV ----------
  envoyerLettreProfil(fichier: File): Observable<{ message: string; profile: ProfilUtilisateur }> {
    const donnees = new FormData();
    donnees.append('lettre', fichier);
    return this.httpClient.post<{ message: string; profile: ProfilUtilisateur }>(`${this.urlbase}/profile/lettre`, donnees);
  }

  telechargerLettreProfil(): Observable<Blob> {
    return this.httpClient.get(`${this.urlbase}/profile/lettre`, { responseType: 'blob' });
  }

  supprimerLettreProfil(): Observable<{ message: string }> {
    return this.httpClient.delete<{ message: string }>(`${this.urlbase}/profile/lettre`);
  }

}
