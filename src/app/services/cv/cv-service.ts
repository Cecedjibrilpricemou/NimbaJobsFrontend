import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Point 4 — générateur de CV */
export interface ExperienceCv {
  poste: string;
  structure: string;
  lieu?: string | null;
  /** "AAAA-MM" */
  debut: string;
  fin?: string | null;
  en_cours: boolean;
  description?: string | null;
}

export interface FormationCv {
  diplome: string;
  etablissement: string;
  debut?: number | null;
  fin?: number | null;
  details?: string | null;
}

export interface LangueCv {
  langue: string;
  niveau: string;
}

export interface ContenuCv {
  experiences: ExperienceCv[];
  formations: FormationCv[];
  langues: LangueCv[];
  liens: { linkedin?: string; github?: string; portfolio?: string };
  cv_modele: 'classique' | 'moderne';
}

export interface EtatCv extends ContenuCv {
  cv_genere_le: string | null;
  a_un_cv: boolean;
  identite_complete: boolean;
}

export const NIVEAUX_LANGUE = ['Notions', 'Intermédiaire', 'Courant', 'Bilingue', 'Langue maternelle'];

export const MODELES_CV = [
  { valeur: 'classique', libelle: 'Classique', aide: 'Sobre, sur une colonne', icone: 'ri-file-text-line', plus: false },
  { valeur: 'moderne', libelle: 'Moderne', aide: 'Colonne de couleur à gauche', icone: 'ri-layout-left-line', plus: false },
  // Lot 11.2 : compris dans Plus (aperçu pour tous)
  { valeur: 'elegant', libelle: 'Élégant', aide: 'Titres fins et filet doré, compris dans Plus', icone: 'ri-quill-pen-line', plus: true },
] as const;

@Injectable({ providedIn: 'root' })
export class CvService {
  private http = inject(HttpClient);
  private url = `${environment.API_BASE}/cv`;

  lire(): Observable<EtatCv> {
    return this.http.get<EtatCv>(this.url);
  }

  enregistrer(contenu: ContenuCv): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(this.url, contenu);
  }

  /** Aperçu HTML du brouillon (rien n'est enregistré) */
  apercu(contenu: ContenuCv): Observable<string> {
    return this.http.post(`${this.url}/apercu`, contenu, { responseType: 'text' });
  }

  telecharger(): Observable<Blob> {
    return this.http.get(`${this.url}/pdf`, { responseType: 'blob' });
  }

  /** Le CV généré devient le CV proposé à chaque candidature */
  utiliser(): Observable<{ message: string; cv_genere_le: string }> {
    return this.http.post<{ message: string; cv_genere_le: string }>(`${this.url}/utiliser`, {});
  }
}
