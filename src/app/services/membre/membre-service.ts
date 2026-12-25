import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type StatutMembre = 'invite' | 'invitation_expiree' | 'actif' | 'retire';

export interface Membre {
  id: number;
  email: string;
  prenom: string;
  nom: string;
  role: string;
  libelle_role: string;
  statut: StatutMembre;
  lecture_seule: boolean;
  lecture_seule_choisie: boolean;
  invite_le: string;
  jeton_expire_le: string | null;
  accepte_le: string | null;
  retire_le: string | null;
  dernier_acces_le: string | null;
}

export interface ListeMembres {
  membres: Membre[];
  proprietaire: { email: string | null };
  limite: number;
  places_utilisees: number;
  formule: string;
  roles: { valeur: string; libelle: string; permissions: string[] }[];
  permissions: { valeur: string; libelle: string }[];
}

export interface Invitation {
  entreprise: string;
  email: string;
  prenom: string;
  nom: string;
  libelle_role: string;
  expire_le: string;
  compte_existant: boolean;
}

/** Lot 4.1 : membres d'un compte entreprise (page « Membres », invitation, back-office) */
@Injectable({ providedIn: 'root' })
export class MembreService {
  private http = inject(HttpClient);
  private url = environment.API_BASE;

  liste(): Observable<ListeMembres> {
    return this.http.get<ListeMembres>(`${this.url}/entreprise/me/membres`);
  }

  inviter(donnees: { email: string; prenom: string; nom: string; role: string }): Observable<ListeMembres & { message: string }> {
    return this.http.post<ListeMembres & { message: string }>(`${this.url}/entreprise/me/membres`, donnees);
  }

  renvoyer(id: number): Observable<ListeMembres & { message: string }> {
    return this.http.post<ListeMembres & { message: string }>(`${this.url}/entreprise/me/membres/${id}/renvoyer`, {});
  }

  changerRole(id: number, role: string): Observable<ListeMembres & { message: string }> {
    return this.http.put<ListeMembres & { message: string }>(`${this.url}/entreprise/me/membres/${id}`, { role });
  }

  retirer(id: number): Observable<ListeMembres & { message: string }> {
    return this.http.post<ListeMembres & { message: string }>(`${this.url}/entreprise/me/membres/${id}/retirer`, {});
  }

  lectureSeule(id: number, lecture_seule: boolean): Observable<ListeMembres & { message: string }> {
    return this.http.put<ListeMembres & { message: string }>(`${this.url}/entreprise/me/membres/${id}/lecture-seule`, { lecture_seule });
  }

  invitation(jeton: string): Observable<Invitation> {
    return this.http.get<Invitation>(`${this.url}/public/invitations/${jeton}`);
  }

  accepter(jeton: string, donnees: { password?: string; password_confirmation?: string; cgu?: boolean }): Observable<{ message: string; email: string }> {
    return this.http.post<{ message: string; email: string }>(`${this.url}/public/invitations/${jeton}`, donnees);
  }

  /* ----- Back-office ----- */
  adminListe(userId: number): Observable<ListeMembres> {
    return this.http.get<ListeMembres>(`${this.url}/admin/entreprises/${userId}/membres`);
  }

  adminRetirer(id: number, motif: string): Observable<ListeMembres & { message: string }> {
    return this.http.post<ListeMembres & { message: string }>(`${this.url}/admin/membres/${id}/retirer`, { motif });
  }
}
