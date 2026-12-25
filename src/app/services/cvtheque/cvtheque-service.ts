import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Lot 11.1 : fiche montrée aux entreprises (aucune donnée de contact) */
export interface ProfilCvtheque {
  id: number;
  nom: string;
  type_profil: string | null;
  metier: string | null;
  domaine: string | null;
  filiere: string | null;
  niveau_etude: string | null;
  annees_experience: number | null;
  ville: string | null;
  pays: string | null;
  competences: string[];
  langues: unknown[];
  disponibilite: string | null;
  presentation_courte: string | null;
  experiences_verifiees: number;
  deja_contacte_le: string | null;
}

export interface ResultatCvtheque {
  pass_requis: boolean;
  total: number;
  profils: ProfilCvtheque[];
  message?: string;
  page?: number;
  pages?: number;
  quota?: number;
  contacts_utilises?: number;
  offres?: { id: number; titre: string }[];
}

export interface FiltresCvtheque { q?: string; ville?: string; type_profil?: string; verifie?: boolean; page?: number }

export interface MaCvtheque {
  visible: boolean;
  depuis: string | null;
  apercu: ProfilCvtheque;
  contacts: { id: number; entreprise: { id: number; nom: string } | null; offre: { id: number; titre: string } | null; message: string; le: string }[];
}

export interface StatistiquesOffre {
  offre: { id: number; titre: string };
  vues: number;
  candidatures: number;
  taux: number | null;
  par_statut: Record<string, number>;
  vues_depuis: string | null;
  detail: boolean;
  jours: { jour: string; vues: number; candidatures: number }[] | null;
  a_la_une: { periodes: { du: string; au: string }[]; vues_jour_pendant: number | null; vues_jour_hors: number | null } | null;
}

/** Lot 11.1 : CVthèque (candidat et entreprise) et statistiques des offres */
@Injectable({ providedIn: 'root' })
export class CvthequeService {
  private http = inject(HttpClient);
  private url = environment.API_BASE;

  /* Candidat */
  moi(): Observable<MaCvtheque> {
    return this.http.get<MaCvtheque>(`${this.url}/cvtheque`);
  }

  regler(visible: boolean): Observable<{ message: string; visible: boolean }> {
    return this.http.put<{ message: string; visible: boolean }>(`${this.url}/cvtheque`, { visible });
  }

  /* Entreprise */
  chercher(filtres: FiltresCvtheque): Observable<ResultatCvtheque> {
    let params = new HttpParams();
    for (const [cle, valeur] of Object.entries(filtres)) {
      if (valeur !== undefined && valeur !== null && valeur !== '' && valeur !== false) params = params.set(cle, valeur === true ? '1' : String(valeur));
    }
    return this.http.get<ResultatCvtheque>(`${this.url}/entreprise/me/cvtheque`, { params });
  }

  contacter(id: number, message: string, offre_id: number | null): Observable<{ message: string; contacts_utilises: number; deja_contacte_le: string }> {
    return this.http.post<{ message: string; contacts_utilises: number; deja_contacte_le: string }>(`${this.url}/entreprise/me/cvtheque/${id}/contacter`, { message, offre_id });
  }

  /* Statistiques */
  statistiques(offreId: number | string): Observable<StatistiquesOffre> {
    return this.http.get<StatistiquesOffre>(`${this.url}/entreprise/me/offres/${offreId}/statistiques`);
  }

  /** Public : le navigateur signale l'ouverture de l'offre (erreurs ignorées) */
  signalerVue(offreId: number | string): Observable<void> {
    return this.http.post<void>(`${this.url}/public/offres/${offreId}/vue`, {});
  }
}
