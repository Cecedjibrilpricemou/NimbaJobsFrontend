import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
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
  /** La personne autorise le téléchargement de son CV */
  cv_telechargeable?: boolean;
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
  /** CV téléchargeables pour cette recherche (null sans mot-clé) */
  cv_disponibles?: number | null;
  telechargements_jour?: number;
  plafond_jour?: number;
  cv_par_zip?: number;
}

export interface FiltresCvtheque { q?: string; ville?: string; type_profil?: string; verifie?: boolean; cv?: boolean; page?: number }

/** Réglages du candidat : visible dans la CVthèque, CV téléchargeable */
export interface ReglageCvtheque { visible?: boolean; cv?: boolean }

export interface MaCvtheque {
  visible: boolean;
  depuis: string | null;
  apercu: ProfilCvtheque;
  cv_telechargeable: boolean;
  a_un_cv: boolean;
  telechargements?: { id: number; entreprise: { id: number; nom: string } | null; le: string }[];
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

  regler(reglage: ReglageCvtheque): Observable<{ message: string; visible: boolean; cv_telechargeable: boolean }> {
    return this.http.put<{ message: string; visible: boolean; cv_telechargeable: boolean }>(`${this.url}/cvtheque`, reglage);
  }

  /* Entreprise */
  chercher(filtres: FiltresCvtheque): Observable<ResultatCvtheque> {
    let params = new HttpParams();
    for (const [cle, valeur] of Object.entries(filtres)) {
      if (valeur !== undefined && valeur !== null && valeur !== '' && valeur !== false) params = params.set(cle, valeur === true ? '1' : String(valeur));
    }
    return this.http.get<ResultatCvtheque>(`${this.url}/entreprise/me/cvtheque`, { params });
  }

  /** CV d'une personne (si elle l'a autorisé) */
  telechargerCv(id: number): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.url}/entreprise/me/cvtheque/${id}/cv`, { responseType: 'blob', observe: 'response' });
  }

  /** ZIP des CV d'une recherche par mot-clé, sans les fiches décochées */
  telechargerZip(filtres: FiltresCvtheque, exclus: number[]): Observable<HttpResponse<Blob>> {
    const corps: Record<string, unknown> = { exclus };
    for (const [cle, valeur] of Object.entries(filtres)) {
      if (cle !== 'page' && valeur !== undefined && valeur !== null && valeur !== '' && valeur !== false) corps[cle] = valeur;
    }
    return this.http.post(`${this.url}/entreprise/me/cvtheque/cv-zip`, corps, { responseType: 'blob', observe: 'response' });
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
