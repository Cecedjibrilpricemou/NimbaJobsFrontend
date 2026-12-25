import { HttpClient, HttpEvent } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { CandidatureModel, CandidatureResponseModel, ModeEntretien, ReponseEntretien } from '../../models/candidature/candidature-model';
import { environment } from '../../../environments/environment';

/**
 * Appels API liés aux candidatures.
 * Le token est ajouté automatiquement par l'intercepteur (auth-interceptor).
 */
@Injectable({ providedIn: 'root' })
export class CandidatureService {
  private urlbase = environment.API_BASE;
  private httpclient = inject(HttpClient);

  /**
   * Liste des candidatures, filtrée par l'API selon le rôle connecté :
   * étudiant = les siennes, entreprise = celles reçues, admin = toutes.
   */
  getlistecandidature(): Observable<CandidatureModel[]> {
    return this.httpclient.get<CandidatureModel[]>(`${this.urlbase}/candidature`);
  }

  /**
   * Candidatures de l'étudiant connecté.
   * Correction lot 3 : l'ancien appel passait un "user_id" lu dans le
   * localStorage qui n'était jamais enregistré -> liste toujours vide.
   * L'API identifie l'étudiant grâce à son token : aucun id à envoyer.
   */
  mesCandidatures(): Observable<CandidatureModel[]> {
    return this.httpclient.get<CandidatureModel[]>(`${this.urlbase}/candidature`);
  }

  /**
   * Postuler à une offre. "donnees" est un FormData contenant
   * offre_id, lettre_motivation et le fichier PDF "cv".
   * (Ne pas fixer Content-Type : le navigateur ajoute lui-même le
   * "multipart/form-data; boundary=..." nécessaire à l'envoi du fichier.)
   */
  /** Envoi avec suivi de la progression (CV joint sur une connexion lente) */
  postuler(donnees: FormData): Observable<HttpEvent<CandidatureResponseModel>> {
    return this.httpclient.post<CandidatureResponseModel>(`${this.urlbase}/postuler`, donnees, { reportProgress: true, observe: 'events' });
  }

  /** Le candidat retire sa candidature (possible tant qu'elle est envoyée ou consultée). */
  retirerCandidature(candidatureId: string | number): Observable<{ message: string }> {
    return this.httpclient.delete<{ message: string }>(`${this.urlbase}/candidature/${candidatureId}`);
  }

  /**
   * Télécharge le CV PDF (route protégée -> on récupère un Blob avec le
   * token, puis on déclenche le téléchargement dans le navigateur).
   */
  telechargerCv(candidatureId: string | number): Observable<Blob> {
    return this.httpclient.get(`${this.urlbase}/candidature/${candidatureId}/cv`, { responseType: 'blob' });
  }

  /** Lettre de motivation jointe en PDF */
  telechargerLettre(candidatureId: string | number): Observable<Blob> {
    return this.httpclient.get(`${this.urlbase}/candidature/${candidatureId}/lettre`, { responseType: 'blob' });
  }

  /** Accepter une candidature (entreprise / admin). Le statut est fixé par l'API. */
  accepterCandidature(candidatureId: string): Observable<CandidatureResponseModel> {
    return this.httpclient.put<CandidatureResponseModel>(`${this.urlbase}/validercandidatures/${candidatureId}`, {});
  }

  /**
   * Priorité 2 — faire avancer une candidature (entreprise / admin) :
   * vue, entretien (date + lieu obligatoires), acceptee, refusee.
   * "message" est visible par le candidat (consignes, motif…).
   */
  changerStatut(candidatureId: string | number, donnees: {
    status: 'vue' | 'entretien' | 'acceptee' | 'refusee';
    message?: string | null;
    date_entretien?: string;
    lieu_entretien?: string;
    /** Lot 6.2 : sur place (adresse), téléphone (numéro) ou lien https, et durée */
    mode_entretien?: ModeEntretien;
    lien_entretien?: string;
    duree_entretien?: number;
  }): Observable<CandidatureResponseModel> {
    return this.httpclient.put<CandidatureResponseModel>(`${this.urlbase}/candidature/${candidatureId}/statut`, donnees);
  }

  /** Lot 6.2 : fichier calendrier (.ics) de l'entretien (candidat, entreprise, admin) */
  telechargerEntretienIcs(candidatureId: string | number): Observable<Blob> {
    return this.httpclient.get(`${this.urlbase}/candidature/${candidatureId}/entretien.ics`, { responseType: 'blob' });
  }

  /** Lot 6.2 : la personne candidate confirme ou propose un autre créneau (message obligatoire) */
  repondreEntretien(candidatureId: string | number, reponse: ReponseEntretien, message?: string): Observable<CandidatureResponseModel> {
    return this.httpclient.put<CandidatureResponseModel>(`${this.urlbase}/candidature/${candidatureId}/entretien/reponse`, { reponse, message });
  }

  /** Lot A2 : revenir sur une acceptation (motif obligatoire, envoyé au candidat ; le dossier est clos). */
  annulerAcceptation(candidatureId: string | number, motif: string): Observable<CandidatureResponseModel> {
    return this.httpclient.post<CandidatureResponseModel>(`${this.urlbase}/candidature/${candidatureId}/annuler-acceptation`, { motif });
  }

  /** Refuser une candidature (entreprise / admin). */
  refuserCandidature(candidatureId: string): Observable<CandidatureResponseModel> {
    return this.httpclient.put<CandidatureResponseModel>(`${this.urlbase}/refusercandidatures/${candidatureId}`, {});
  }
}

/** Déclenche le téléchargement d'un Blob dans le navigateur. */
export function enregistrerFichier(blob: Blob, nomFichier: string): void {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nomFichier;
  lien.click();
  URL.revokeObjectURL(url);
}
