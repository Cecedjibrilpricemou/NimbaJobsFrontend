import { HttpClient, HttpEvent } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type StatutIdentite = 'en_attente' | 'verifiee' | 'refusee';

/** Ma vérification d'identité (sans les fichiers) */
export interface MaVerification {
  statut: StatutIdentite;
  type_piece: string;
  motif: string | null;
  soumis_le: string | null;
  decide_le: string | null;
}

export interface EtatIdentite {
  verification: MaVerification | null;
  telephone_requis: boolean;
  /** Types de pièces acceptés : code → libellé */
  types: Record<string, string>;
}

/** Une pièce telle que l'admin la voit dans l'onglet « Identités » */
export interface IdentiteAdmin {
  id: number;
  statut: StatutIdentite;
  type_piece: string;
  type_libelle: string;
  a_recto: boolean;
  a_verso: boolean;
  motif: string | null;
  soumis_le: string | null;
  decide_le: string | null;
  personne: {
    email: string | null;
    prenom: string | null;
    nom: string | null;
    telephone: string | null;
    ville: string | null;
    pays: string | null;
  };
}

/**
 * Petits boulots (A3.1) : vérification de la pièce d'identité des particuliers.
 * La pièce n'est jamais publique : seul l'admin peut l'ouvrir.
 */
@Injectable({ providedIn: 'root' })
export class IdentiteService {
  private http = inject(HttpClient);
  private api = environment.API_BASE;

  etat(): Observable<EtatIdentite> {
    return this.http.get<EtatIdentite>(`${this.api}/identite`);
  }

  envoyer(typePiece: string, recto: File, verso: File | null, telephone: string | null): Observable<HttpEvent<{ message: string; verification: MaVerification }>> {
    const fd = new FormData();
    fd.append('type_piece', typePiece);
    fd.append('recto', recto, recto.name);
    if (verso) fd.append('verso', verso, verso.name);
    if (telephone) fd.append('telephone', telephone);
    return this.http.post<{ message: string; verification: MaVerification }>(`${this.api}/identite`, fd, { reportProgress: true, observe: 'events' });
  }

  liste(statut: StatutIdentite | null): Observable<{ identites: IdentiteAdmin[] }> {
    const params: Record<string, string> = statut ? { statut } : {};
    return this.http.get<{ identites: IdentiteAdmin[] }>(`${this.api}/admin/identites`, { params });
  }

  piece(id: number, face: 'recto' | 'verso'): Observable<Blob> {
    return this.http.get(`${this.api}/admin/identites/${id}/${face}`, { responseType: 'blob' });
  }

  valider(id: number): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.api}/admin/identites/${id}/valider`, {});
  }

  refuser(id: number, motif: string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.api}/admin/identites/${id}/refuser`, { motif });
  }
}
