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
  /** Lot A3.3 : réponses pas encore lues, personnes retenues (ou mission terminée) */
  reponses_nouvelles: number;
  retenues: number;
  created_at: string;
}

/** Lot A3.3 : une réponse à mon petit boulot */
export interface ReponseRecue {
  id: number;
  status: 'en_attente' | 'vue' | 'retenue' | 'refusee' | 'terminee' | 'annulee' | 'cloturee';
  message: string;
  a_cv: boolean;
  /** Prénom + initiale avant « Retenir », nom complet ensuite */
  nom: string;
  ville: string | null;
  /** Seulement une fois la personne retenue */
  telephone: string | null;
  message_publieur: string | null;
  retenue_le: string | null;
  terminee_le: string | null;
  /** Lot 7.1 : compétences du profil à cocher au moment de « Mission terminée » */
  competences_proposees?: string[];
  annulee_le: string | null;
  annulee_par: 'publieur' | 'candidat' | null;
  motif_annulation: string | null;
  created_at: string;
}

export interface ReponsesRecues {
  petit_boulot: { id: number; titre: string; nombre_personnes: number; debut_le: string; fin_le: string; commence: boolean };
  retenues: number;
  reponses: ReponseRecue[];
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

  // ---------- Lot A3.3 : réponses ----------

  /** Candidat : répondre (FormData : message, cv facultatif, cv_profil, telephone si absent du profil) */
  repondre(id: number, donnees: FormData): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.api}/${id}/postuler`, donnees);
  }

  /** Candidat retenu : se désister avec un motif */
  desister(candidatureId: number | string, motif: string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.api}/candidatures/${candidatureId}/desister`, { motif });
  }

  reponses(id: number): Observable<ReponsesRecues> {
    return this.http.get<ReponsesRecues>(`${this.api}/${id}/reponses`);
  }

  /** Retenir, refuser (message facultatif), terminer, annuler (motif obligatoire) */
  decider(reponseId: number, action: 'retenir' | 'refuser' | 'terminer' | 'annuler', corps: { message?: string; motif?: string; competences?: string[]; recommande?: boolean } = {}):
    Observable<{ message: string; reponse: ReponseRecue }> {
    return this.http.put<{ message: string; reponse: ReponseRecue }>(`${this.api}/reponses/${reponseId}/${action}`, corps);
  }
}
