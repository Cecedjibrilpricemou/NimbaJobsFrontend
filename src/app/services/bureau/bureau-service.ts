import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Lot 8.1 « NimbaJobs Bureau » : clients (sans compte) et dossiers */
export type StatutDossier = 'ouvert' | 'en_attente' | 'termine' | 'archive';
export type TypeClient = 'personne' | 'entreprise';

export interface ClientBureau {
  id: number;
  nom: string;
  type: TypeClient;
  telephone: string | null;
  email: string | null;
  adresse: string | null;
  note: string | null;
  dossiers_count?: number;
  dossiers_en_cours_count?: number;
  created_at?: string;
}

export interface MembreEquipe { id: number; nom: string; role: string }

export interface DossierBureau {
  id: number;
  numero: number;
  titre: string;
  statut: StatutDossier;
  client: { id: number; nom: string } | null;
  responsable: { id: number; nom: string; actif: boolean } | null;
  echeance: string | null;
  en_retard: boolean;
  termine_le: string | null;
  modifie_le: string | null;
  // Détail seulement
  description?: string | null;
  client_detail?: ClientBureau | null;
  cree_le?: string | null;
}

export interface ContexteDossiers {
  statuts: Record<StatutDossier, string>;
  equipe: MembreEquipe[];
  /** null = pas de limite (pass) */
  limite: number | null;
  en_cours: number;
  /** Personne connectée (responsable proposé par défaut) */
  moi: number;
}

export interface SaisieDossier {
  titre?: string;
  description?: string | null;
  client_id?: number | null;
  responsable_id?: number | null;
  echeance?: string | null;
  statut?: StatutDossier;
}

export type SaisieClient = Partial<Pick<ClientBureau, 'nom' | 'type' | 'telephone' | 'email' | 'adresse' | 'note'>>;

export const LIBELLES_STATUT_DOSSIER: Record<StatutDossier, string> = {
  ouvert: 'Ouvert', en_attente: 'En attente', termine: 'Terminé', archive: 'Archivé',
};

@Injectable({ providedIn: 'root' })
export class BureauService {
  private http = inject(HttpClient);
  private api = `${environment.API_BASE}/bureau`;

  dossiers(filtres: { statut?: string; responsable?: string; client_id?: number; q?: string } = {}):
    Observable<{ dossiers: DossierBureau[] } & ContexteDossiers> {
    let params = new HttpParams();
    for (const [cle, valeur] of Object.entries(filtres)) {
      if (valeur !== undefined && valeur !== null && valeur !== '') params = params.set(cle, String(valeur));
    }
    return this.http.get<{ dossiers: DossierBureau[] } & ContexteDossiers>(`${this.api}/dossiers`, { params });
  }

  dossier(id: number): Observable<{ dossier: DossierBureau } & ContexteDossiers> {
    return this.http.get<{ dossier: DossierBureau } & ContexteDossiers>(`${this.api}/dossiers/${id}`);
  }

  creerDossier(saisie: SaisieDossier): Observable<{ message: string; dossier: DossierBureau }> {
    return this.http.post<{ message: string; dossier: DossierBureau }>(`${this.api}/dossiers`, saisie);
  }

  modifierDossier(id: number, saisie: SaisieDossier): Observable<{ message: string; dossier: DossierBureau }> {
    return this.http.put<{ message: string; dossier: DossierBureau }>(`${this.api}/dossiers/${id}`, saisie);
  }

  clients(q = ''): Observable<{ clients: ClientBureau[]; types: TypeClient[] }> {
    const params = q ? new HttpParams().set('q', q) : undefined;
    return this.http.get<{ clients: ClientBureau[]; types: TypeClient[] }>(`${this.api}/clients`, { params });
  }

  client(id: number): Observable<{ client: ClientBureau; dossiers: DossierBureau[] }> {
    return this.http.get<{ client: ClientBureau; dossiers: DossierBureau[] }>(`${this.api}/clients/${id}`);
  }

  creerClient(saisie: SaisieClient): Observable<{ message: string; client: ClientBureau }> {
    return this.http.post<{ message: string; client: ClientBureau }>(`${this.api}/clients`, saisie);
  }

  modifierClient(id: number, saisie: SaisieClient): Observable<{ message: string; client: ClientBureau }> {
    return this.http.put<{ message: string; client: ClientBureau }>(`${this.api}/clients/${id}`, saisie);
  }

  supprimerClient(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.api}/clients/${id}`);
  }
}
