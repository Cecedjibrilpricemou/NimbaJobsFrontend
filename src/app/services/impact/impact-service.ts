import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Lot 12 : rapport d'impact public et établissements (chiffres seulement) */
export interface Groupe { libelle: string; total: number }

export interface ImpactPublic {
  genere_le: string;
  depuis_le: string | null;
  chiffres: {
    candidats_inscrits: number;
    entreprises_verifiees: number;
    offres_publiees: number;
    candidatures: number;
    personnes_placees: number;
    petits_boulots_termines: number;
    experiences_verifiees: number;
    taux_reponse: number | null;
    delai_moyen_jours: number | null;
    femmes_placees_pct: number | null;
  };
  par_pays: Groupe[];
  evolution: { mois: string; candidatures: number; placements: number }[];
}

export type TypeEtablissement = 'universite' | 'ecole' | 'centre_formation' | 'autre';

export interface EspaceEtablissement {
  nom: string;
  type: TypeEtablissement;
  ville: string | null;
  code: string;
  actif: boolean;
  etudiants: number;
  seuil: number;
  resultats: {
    avec_cv: number;
    dans_cvtheque: number;
    ont_candidate: number;
    candidatures: number;
    entretiens: number;
    personnes_placees: number;
    par_nature: Record<string, number>;
    experiences_verifiees: number;
    petits_boulots_termines: number;
  } | null;
  filieres: Groupe[];
  genere_le: string;
}

export interface MonEtablissement {
  etablissement: { nom: string; type: TypeEtablissement; ville: string | null } | null;
  depuis: string | null;
  message?: string;
}

export interface Etablissement {
  id: number;
  nom: string;
  type: TypeEtablissement;
  ville: string | null;
  pays: string | null;
  email_contact: string | null;
  code: string;
  jeton_espace: string;
  actif: boolean;
  etudiants?: number;
}

export interface SaisieEtablissement { nom: string; type: TypeEtablissement; ville: string | null; pays: string | null; email_contact: string | null }

export const TYPES_ETABLISSEMENT: { valeur: TypeEtablissement; libelle: string }[] = [
  { valeur: 'universite', libelle: 'Université' },
  { valeur: 'ecole', libelle: 'École' },
  { valeur: 'centre_formation', libelle: 'Centre de formation' },
  { valeur: 'autre', libelle: 'Autre' },
];

@Injectable({ providedIn: 'root' })
export class ImpactService {
  private http = inject(HttpClient);
  private api = environment.API_BASE;

  impact(): Observable<ImpactPublic> {
    return this.http.get<ImpactPublic>(`${this.api}/public/impact`);
  }

  espace(jeton: string): Observable<EspaceEtablissement> {
    return this.http.get<EspaceEtablissement>(`${this.api}/public/etablissements/${encodeURIComponent(jeton)}`);
  }

  /* Candidat */
  monEtablissement(): Observable<MonEtablissement> {
    return this.http.get<MonEtablissement>(`${this.api}/etablissement`);
  }

  rattacher(code: string): Observable<MonEtablissement> {
    return this.http.put<MonEtablissement>(`${this.api}/etablissement`, { code });
  }

  detacher(): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.api}/etablissement`);
  }

  /* Admin */
  liste(): Observable<{ lignes: Etablissement[] }> {
    return this.http.get<{ lignes: Etablissement[] }>(`${this.api}/admin/etablissements`);
  }

  creer(saisie: SaisieEtablissement): Observable<{ message: string; etablissement: Etablissement }> {
    return this.http.post<{ message: string; etablissement: Etablissement }>(`${this.api}/admin/etablissements`, saisie);
  }

  modifier(id: number, valeurs: Partial<SaisieEtablissement & { actif: boolean }>): Observable<{ message: string; etablissement: Etablissement }> {
    return this.http.put<{ message: string; etablissement: Etablissement }>(`${this.api}/admin/etablissements/${id}`, valeurs);
  }

  nouveauLien(id: number): Observable<{ message: string; etablissement: Etablissement }> {
    return this.http.post<{ message: string; etablissement: Etablissement }>(`${this.api}/admin/etablissements/${id}/nouveau-lien`, {});
  }
}
