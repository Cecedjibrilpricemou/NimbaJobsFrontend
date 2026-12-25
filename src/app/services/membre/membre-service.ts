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

/** Rôle prêt à l'emploi, ou personnalisé (lot 4.2, valeur « perso-{id} ») */
export interface RoleMembre {
  valeur: string;
  libelle: string;
  permissions: string[];
  personnalise: boolean;
  id: number | null;
  utilise_par: number | null;
}

export interface ListeMembres {
  membres: Membre[];
  proprietaire: { email: string | null };
  limite: number;
  places_utilisees: number;
  formule: string;
  roles: RoleMembre[];
  max_roles: number;
  permissions: { valeur: string; libelle: string }[];
}

export interface Passation {
  a_reprendre: { dossiers: number; taches: number };
  equipe: { id: number; nom: string; role: string; absent_jusqu_au?: string | null }[];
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

  /** Lot 9 : reprendre_par = qui reprend ses dossiers en cours et ses tâches à faire */
  retirer(id: number, reprendre_par?: number | null): Observable<ListeMembres & { message: string }> {
    return this.http.post<ListeMembres & { message: string }>(`${this.url}/entreprise/me/membres/${id}/retirer`, reprendre_par ? { reprendre_par } : {});
  }

  /** Lot 9 : ce que la personne a encore en charge, et qui peut le reprendre */
  passation(id: number): Observable<Passation> {
    return this.http.get<Passation>(`${this.url}/entreprise/me/membres/${id}/passation`);
  }

  lectureSeule(id: number, lecture_seule: boolean): Observable<ListeMembres & { message: string }> {
    return this.http.put<ListeMembres & { message: string }>(`${this.url}/entreprise/me/membres/${id}/lecture-seule`, { lecture_seule });
  }

  /* ----- Lot 4.2 : rôles personnalisés ----- */
  creerRole(nom: string, permissions: string[]): Observable<ListeMembres & { message: string }> {
    return this.http.post<ListeMembres & { message: string }>(`${this.url}/entreprise/me/roles`, { nom, permissions });
  }

  modifierRole(id: number, nom: string, permissions: string[]): Observable<ListeMembres & { message: string }> {
    return this.http.put<ListeMembres & { message: string }>(`${this.url}/entreprise/me/roles/${id}`, { nom, permissions });
  }

  supprimerRole(id: number): Observable<ListeMembres & { message: string }> {
    return this.http.delete<ListeMembres & { message: string }>(`${this.url}/entreprise/me/roles/${id}`);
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
