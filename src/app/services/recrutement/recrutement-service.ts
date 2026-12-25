import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Lot 6.1 : note interne de l'équipe (jamais visible par la personne candidate) */
export interface NoteInterne {
  id: number;
  texte: string;
  auteur: string | null;
  cree_le: string;
  modifiee: boolean;
  /** Son auteur peut la corriger ou la retirer pendant 15 minutes */
  modifiable: boolean;
  modifiable_jusqu_a: string;
}

export type StatutModele = 'entretien' | 'acceptee' | 'refusee';

export interface ModeleMessage { id: number; nom: string; statut: StatutModele; texte: string }

export interface ListeModeles {
  modeles: ModeleMessage[];
  /** Gratuit : 3, avec un pass : 20 */
  limite: number;
  variables: string[];
  /** Valeur de {entreprise} */
  entreprise: string;
}

@Injectable({ providedIn: 'root' })
export class RecrutementService {
  private http = inject(HttpClient);
  private url = environment.API_BASE;

  notes(candidatureId: string | number): Observable<{ notes: NoteInterne[] }> {
    return this.http.get<{ notes: NoteInterne[] }>(`${this.url}/candidature/${candidatureId}/notes`);
  }

  ajouterNote(candidatureId: string | number, texte: string): Observable<{ message: string; note: NoteInterne }> {
    return this.http.post<{ message: string; note: NoteInterne }>(`${this.url}/candidature/${candidatureId}/notes`, { texte });
  }

  modifierNote(id: number, texte: string): Observable<{ message: string; note: NoteInterne }> {
    return this.http.put<{ message: string; note: NoteInterne }>(`${this.url}/notes-candidature/${id}`, { texte });
  }

  supprimerNote(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.url}/notes-candidature/${id}`);
  }

  modeles(): Observable<ListeModeles> {
    return this.http.get<ListeModeles>(`${this.url}/entreprise/me/modeles-messages`);
  }

  creerModele(m: Omit<ModeleMessage, 'id'>): Observable<{ message: string; modele: ModeleMessage }> {
    return this.http.post<{ message: string; modele: ModeleMessage }>(`${this.url}/entreprise/me/modeles-messages`, m);
  }

  modifierModele(id: number, m: Omit<ModeleMessage, 'id'>): Observable<{ message: string; modele: ModeleMessage }> {
    return this.http.put<{ message: string; modele: ModeleMessage }>(`${this.url}/entreprise/me/modeles-messages/${id}`, m);
  }

  supprimerModele(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.url}/entreprise/me/modeles-messages/${id}`);
  }
}

/** Remplace {prenom}, {offre} et {entreprise} ; une variable sans valeur disparaît proprement */
export function remplirModele(texte: string, valeurs: { prenom?: string | null; offre?: string | null; entreprise?: string | null }): string {
  return texte
    .replace(/\{(prenom|offre|entreprise)\}/g, (_, cle: 'prenom' | 'offre' | 'entreprise') => (valeurs[cle] ?? '').trim())
    .replace(/[ \t]+([,.])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ');
}
