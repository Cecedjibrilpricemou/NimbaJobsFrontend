import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PeriodeSalaire } from '../../shared/lieu-offre';

export type EtatPetitBoulot = 'en_ligne' | 'en_verification' | 'retire' | 'commence';

/** Ce que l'on envoie pour publier ou modifier un petit boulot */
export interface SaisiePetitBoulot {
  titre: string;
  description: string;
  categorie: string;
  pays: string;
  a_distance: boolean;
  ville: string | null;
  quartier: string | null;
  /** Dates ISO 8601 (avec le fuseau) */
  debut_le: string;
  fin_le: string;
  nombre_personnes: number;
  salaire: number;
  devise: string;
  salaire_periode: PeriodeSalaire;
}

/** Un de mes petits boulots */
export interface MonPetitBoulot extends Omit<SaisiePetitBoulot, 'salaire'> {
  id: number;
  salaire: number | string;
  etat: EtatPetitBoulot;
  candidatures_count: number;
  created_at: string;
}

export interface MesPetitsBoulots {
  petits_boulots: MonPetitBoulot[];
  /** Toujours vrai pour une entreprise */
  identite_verifiee: boolean;
  /** Particulier seulement */
  limites: { en_ligne: number; max_en_ligne: number; cette_semaine: number; max_par_semaine: number } | null;
  categories: Record<string, string>;
}

export interface ReponsePetitBoulot {
  message: string;
  en_verification: boolean;
  petit_boulot: MonPetitBoulot;
}

/** Lot A3.2 : publier, modifier et retirer ses petits boulots (candidat vérifié ou entreprise validée) */
@Injectable({ providedIn: 'root' })
export class PetitBoulotService {
  private http = inject(HttpClient);
  private api = `${environment.API_BASE}/petits-boulots`;

  mes(): Observable<MesPetitsBoulots> {
    return this.http.get<MesPetitsBoulots>(`${this.api}/mes`);
  }

  publier(saisie: SaisiePetitBoulot): Observable<ReponsePetitBoulot> {
    return this.http.post<ReponsePetitBoulot>(this.api, saisie);
  }

  modifier(id: number, saisie: SaisiePetitBoulot): Observable<ReponsePetitBoulot> {
    return this.http.put<ReponsePetitBoulot>(`${this.api}/${id}`, saisie);
  }

  retirer(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.api}/${id}`);
  }
}
