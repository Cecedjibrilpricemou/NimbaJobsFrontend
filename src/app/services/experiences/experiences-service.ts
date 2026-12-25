import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Lot 7.1 : expérience confirmée par une entreprise vérifiée ou la personne qui a publié le petit boulot */
export interface ExperienceVerifiee {
  id: number;
  source: 'stage' | 'petit_boulot';
  type: string;
  titre: string;
  structure: string;
  debut: string | null;
  fin: string | null;
  competences: string[] | null;
  recommande: boolean | null;
  attestation_code: string | null;
  confirme_le: string | null;
  masquee: boolean;
}

@Injectable({ providedIn: 'root' })
export class ExperiencesService {
  private http = inject(HttpClient);
  private api = `${environment.API_BASE}/experiences-verifiees`;

  mes(): Observable<{ experiences: ExperienceVerifiee[] }> {
    return this.http.get<{ experiences: ExperienceVerifiee[] }>(this.api);
  }

  /** Le candidat peut seulement masquer ou afficher une expérience, jamais la modifier */
  masquer(id: number, masquee: boolean): Observable<{ message: string; experience: ExperienceVerifiee }> {
    return this.http.put<{ message: string; experience: ExperienceVerifiee }>(`${this.api}/${id}`, { masquee });
  }
}
