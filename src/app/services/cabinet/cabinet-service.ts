import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { MembreEquipe } from '../bureau/bureau-service';

/** Lots C1 à C4 « Cabinets » : un compte entreprise qui recrute pour des clients */
export type StatutMandat = 'ouvert' | 'suspendu' | 'pourvu' | 'annule';
export type ContratMandat = 'cdi' | 'cdd' | 'stage' | 'interim' | 'autre';

export interface Mandat {
  id: number;
  numero: number;
  reference: string;
  client: { id: number; nom: string } | null;
  poste: string;
  nombre_postes: number;
  lieu: string | null;
  type_contrat: ContratMandat | null;
  date_limite: string | null;
  conditions: string | null;
  statut: StatutMandat;
  en_retard: boolean;
  jours_restants: number | null;
  responsable: { id: number; nom: string; actif: boolean } | null;
  cree_le: string | null;
  cloture_le: string | null;
  /** Lot C2 : avancement */
  offres_count?: number;
  candidatures_count?: number;
}

/** Lot C2 : offre publiée pour un mandat (fiche du mandat) */
export interface OffreMandat {
  id: number;
  titre: string;
  statut: string;
  type: string;
  client_confidentiel: boolean;
  date_fin: string | null;
  candidatures_count: number;
}

export interface ReponseMandats {
  mandats: Mandat[];
  clients: { id: number; nom: string }[];
  equipe: MembreEquipe[];
  statuts: Record<StatutMandat, string>;
  contrats: ContratMandat[];
}

export interface SaisieMandat {
  client_id?: number | null;
  nouveau_client?: string | null;
  poste?: string;
  nombre_postes?: number;
  lieu?: string | null;
  type_contrat?: ContratMandat | null;
  date_limite?: string | null;
  conditions?: string | null;
  statut?: StatutMandat;
  responsable_id?: number | null;
}

export interface FiltresMandats { statut?: string; client_id?: number | null; q?: string }

export const LIBELLES_STATUTS_MANDAT: Record<StatutMandat, string> = { ouvert: 'Ouvert', suspendu: 'Suspendu', pourvu: 'Pourvu', annule: 'Annulé' };
export const LIBELLES_CONTRATS: Record<ContratMandat, string> = { cdi: 'CDI', cdd: 'CDD', stage: 'Stage', interim: 'Intérim', autre: 'Autre' };

/** Badge du statut d'un mandat (couleurs communes de l'application) */
export function badgeMandat(statut: StatutMandat): string {
  return { ouvert: 'badge-statut badge-vue', suspendu: 'badge-statut badge-entretien', pourvu: 'badge-statut badge-acceptee', annule: 'badge-statut badge-refusee' }[statut];
}

@Injectable({ providedIn: 'root' })
export class CabinetService {
  private http = inject(HttpClient);
  private url = `${environment.API_BASE}/entreprise/me`;

  activer(actif: boolean): Observable<{ message: string; cabinet: boolean }> {
    return this.http.put<{ message: string; cabinet: boolean }>(`${this.url}/cabinet`, { actif });
  }

  mandats(filtres: FiltresMandats = {}): Observable<ReponseMandats> {
    let params = new HttpParams();
    if (filtres.statut) params = params.set('statut', filtres.statut);
    if (filtres.client_id) params = params.set('client_id', String(filtres.client_id));
    if (filtres.q?.trim()) params = params.set('q', filtres.q.trim());
    return this.http.get<ReponseMandats>(`${this.url}/mandats`, { params });
  }

  mandat(id: number): Observable<{ mandat: Mandat; offres?: OffreMandat[] }> {
    return this.http.get<{ mandat: Mandat; offres?: OffreMandat[] }>(`${this.url}/mandats/${id}`);
  }

  creer(saisie: SaisieMandat): Observable<{ message: string; mandat: Mandat }> {
    return this.http.post<{ message: string; mandat: Mandat }>(`${this.url}/mandats`, saisie);
  }

  modifier(id: number, saisie: SaisieMandat): Observable<{ message: string; mandat: Mandat }> {
    return this.http.put<{ message: string; mandat: Mandat }>(`${this.url}/mandats/${id}`, saisie);
  }
}
