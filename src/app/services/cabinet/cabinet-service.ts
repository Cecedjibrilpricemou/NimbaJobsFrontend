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

/** Lot C3 : liste courte */
export type StatutPresentation = 'en_attente_accord' | 'accord_refuse' | 'presente' | 'retenu' | 'ecarte' | 'retire';

export interface PresentationCabinet {
  id: number;
  candidature_id: number;
  candidat: string;
  offre: string | null;
  statut: StatutPresentation;
  note_cabinet: string | null;
  accord_le: string | null;
  decision_le: string | null;
  avis_client: string | null;
  cree_le: string | null;
}

export interface CandidatureDisponible { id: number; candidat: string; offre: string | null; status: string }
export interface LienClient { actif: boolean; expire_le: string | null }

export interface FicheMandat {
  mandat: Mandat;
  offres?: OffreMandat[];
  presentations?: PresentationCabinet[];
  candidatures_disponibles?: CandidatureDisponible[];
  lien_client?: LienClient;
}

/** Demande vue par la personne candidate */
export interface PresentationCandidat {
  id: number;
  statut: 'en_attente_accord' | 'accord_refuse' | 'presente';
  poste: string | null;
  offre: string | null;
  cabinet: string | null;
  client: string | null;
  client_confidentiel: boolean;
  cree_le: string | null;
  accord_le: string | null;
}

/** Personne vue par le client (accord donné, sans contacts) */
export interface PresentationClient {
  id: number;
  candidat: string;
  anonyme: boolean;
  niveau_etude: string | null;
  competences: string[];
  note_cabinet: string | null;
  a_cv: boolean;
  statut: 'presente' | 'retenu' | 'ecarte';
  avis_client: string | null;
  decision_le: string | null;
}

export interface PageClient {
  cabinet: string;
  client: string | null;
  mandat: { reference: string; poste: string; nombre_postes: number; lieu: string | null; type_contrat: ContratMandat | null; date_limite: string | null };
  expire_le: string;
  presentations: PresentationClient[];
}

export const LIBELLES_PRESENTATION: Record<StatutPresentation, string> = {
  en_attente_accord: 'En attente de l\'accord', accord_refuse: 'Accord refusé', presente: 'Présentée au client',
  retenu: 'À rencontrer', ecarte: 'Écartée par le client', retire: 'Retirée',
};

export function badgePresentation(statut: StatutPresentation): string {
  return 'badge-statut ' + { en_attente_accord: 'badge-attente', accord_refuse: 'badge-neutre', presente: 'badge-vue', retenu: 'badge-acceptee',
    ecarte: 'badge-refusee', retire: 'badge-neutre' }[statut];
}

/** Lot C4 : tableau de bord du cabinet */
export interface TableauCabinet {
  compteurs: {
    mandats_en_cours: number; mandats_en_retard: number; mandats_pourvus_90j: number; clients_actifs: number;
    accords_en_attente: number; presentes: number; a_rencontrer: number;
  };
  echeances: Mandat[];
  derniers_avis: { mandat_id: number; mandat: string | null; candidat: string | null; statut: 'retenu' | 'ecarte'; avis_client: string | null; decision_le: string | null }[];
  jours_echeance: number;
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

  mandat(id: number): Observable<FicheMandat> {
    return this.http.get<FicheMandat>(`${this.url}/mandats/${id}`);
  }

  creer(saisie: SaisieMandat): Observable<{ message: string; mandat: Mandat }> {
    return this.http.post<{ message: string; mandat: Mandat }>(`${this.url}/mandats`, saisie);
  }

  modifier(id: number, saisie: SaisieMandat): Observable<{ message: string; mandat: Mandat }> {
    return this.http.put<{ message: string; mandat: Mandat }>(`${this.url}/mandats/${id}`, saisie);
  }

  tableau(): Observable<TableauCabinet> {
    return this.http.get<TableauCabinet>(`${this.url}/cabinet/tableau`);
  }

  // ---- Lot C3 : liste courte ----

  ajouterPresentation(mandatId: number, candidatureId: number, note: string | null): Observable<{ message: string; presentation: PresentationCabinet }> {
    return this.http.post<{ message: string; presentation: PresentationCabinet }>(`${this.url}/mandats/${mandatId}/presentations`,
      { candidature_id: candidatureId, note });
  }

  retirerPresentation(mandatId: number, id: number): Observable<{ message: string; presentation: PresentationCabinet }> {
    return this.http.delete<{ message: string; presentation: PresentationCabinet }>(`${this.url}/mandats/${mandatId}/presentations/${id}`);
  }

  creerLienClient(mandatId: number): Observable<{ message: string; url: string; lien_client: LienClient }> {
    return this.http.post<{ message: string; url: string; lien_client: LienClient }>(`${this.url}/mandats/${mandatId}/lien-client`, {});
  }

  desactiverLienClient(mandatId: number): Observable<{ message: string; lien_client: LienClient }> {
    return this.http.delete<{ message: string; lien_client: LienClient }>(`${this.url}/mandats/${mandatId}/lien-client`);
  }

  // Personne candidate
  mesPresentations(): Observable<{ presentations: PresentationCandidat[] }> {
    return this.http.get<{ presentations: PresentationCandidat[] }>(`${environment.API_BASE}/presentations`);
  }

  repondrePresentation(id: number, accord: boolean): Observable<{ message: string; presentation: PresentationCandidat }> {
    return this.http.put<{ message: string; presentation: PresentationCandidat }>(`${environment.API_BASE}/presentations/${id}`, { accord });
  }

  // Client du cabinet (lien sans compte)
  pageClient(jeton: string): Observable<PageClient> {
    return this.http.get<PageClient>(`${environment.API_BASE}/public/mandat-client/${encodeURIComponent(jeton)}`);
  }

  urlCvClient(jeton: string, id: number): string {
    return `${environment.API_BASE}/public/mandat-client/${encodeURIComponent(jeton)}/presentations/${id}/cv`;
  }

  avisClient(jeton: string, id: number, decision: 'retenu' | 'ecarte', avis: string | null): Observable<{ message: string; presentation: PresentationClient }> {
    return this.http.put<{ message: string; presentation: PresentationClient }>(
      `${environment.API_BASE}/public/mandat-client/${encodeURIComponent(jeton)}/presentations/${id}`, { decision, avis });
  }
}
