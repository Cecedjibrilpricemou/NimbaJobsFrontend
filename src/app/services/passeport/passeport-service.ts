import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type BlocPasseport = 'metier' | 'experiences' | 'competences' | 'langues' | 'disponibilite' | 'ville';

/** Lot 7.2 : contenu public du passeport (jamais l'âge, le genre, l'email ni l'adresse) */
export interface ContenuPasseport {
  nom: string;
  mis_a_jour_le: string | null;
  metier?: string | null;
  annees_experience?: number | null;
  presentation?: string | null;
  ville?: string | null;
  disponibilite?: string | null;
  langues?: { langue: string; niveau: string | null }[];
  competences?: string[];
  experiences?: {
    source: 'stage' | 'petit_boulot'; type: string; titre: string; structure: string; debut: string | null; fin: string | null;
    competences: string[]; recommande: boolean | null; code_attestation: string | null;
  }[];
  telephone?: string;
}

export interface ReglagesPasseport {
  actif: boolean;
  code: string;
  url: string;
  blocs: BlocPasseport[];
  nom_complet: boolean;
  telephone: boolean;
}

export interface EtatPasseport {
  message?: string;
  passeport: ReglagesPasseport;
  blocs_disponibles: Record<BlocPasseport, string>;
  apercu: ContenuPasseport;
  qr_svg: string;
}

@Injectable({ providedIn: 'root' })
export class PasseportService {
  private http = inject(HttpClient);
  private api = `${environment.API_BASE}/passeport`;

  etat(): Observable<EtatPasseport> {
    return this.http.get<EtatPasseport>(this.api);
  }

  modifier(reglages: Partial<Omit<ReglagesPasseport, 'code' | 'url'>>): Observable<EtatPasseport> {
    return this.http.put<EtatPasseport>(this.api, reglages);
  }

  nouveauLien(): Observable<EtatPasseport> {
    return this.http.post<EtatPasseport>(`${this.api}/nouveau-lien`, {});
  }

  pdf(): Observable<Blob> {
    return this.http.get(`${this.api}/pdf`, { responseType: 'blob' });
  }

  public(code: string): Observable<{ passeport: ContenuPasseport }> {
    return this.http.get<{ passeport: ContenuPasseport }>(`${environment.API_BASE}/public/passeport/${encodeURIComponent(code)}`);
  }
}
