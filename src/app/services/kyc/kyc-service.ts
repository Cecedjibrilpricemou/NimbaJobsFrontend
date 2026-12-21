import { HttpClient, HttpEvent } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DemandeOtp } from '../../models/user/user-model';
import { DocumentKyc, DossierKyc, InscriptionEntreprise } from '../../models/kyc/kyc-model';

/**
 * KYC entreprise : inscription, dossier (entreprise) et examen (admin). Le jeton est ajouté par l'intercepteur.
 * Le dossier s'ouvre de deux façons : entreprise connectée (/pro/dossier) ou lien personnel reçu
 * par email quand l'admin demande des compléments (/public/dossier/{lien}), sans connexion.
 */
@Injectable({ providedIn: 'root' })
export class KycService {
  private http = inject(HttpClient);
  private api = environment.API_BASE;

  /**
   * Inscription avec les pièces (multipart) : renvoie la progression de l'envoi,
   * puis la demande de code à 6 chiffres (vérification de l'email).
   */
  inscrire(donnees: InscriptionEntreprise, pieces: Record<string, File>): Observable<HttpEvent<DemandeOtp & { message: string }>> {
    const fd = new FormData();
    for (const [cle, valeur] of Object.entries(donnees)) {
      if (valeur === null || valeur === undefined) continue;
      fd.append(cle, typeof valeur === 'boolean' ? (valeur ? '1' : '0') : String(valeur));
    }
    for (const [type, fichier] of Object.entries(pieces)) fd.append(`documents[${type}]`, fichier, fichier.name);
    return this.http.post<DemandeOtp & { message: string }>(`${this.api}/register/entreprise`, fd, { reportProgress: true, observe: 'events' });
  }

  // ---------- Dossier de l'entreprise (connectée, ou par son lien personnel) ----------
  private dossier(lien?: string | null): string {
    return lien ? `${this.api}/public/dossier/${encodeURIComponent(lien)}` : `${this.api}/pro/dossier`;
  }
  monDossier(lien?: string | null): Observable<DossierKyc> {
    return this.http.get<DossierKyc>(this.dossier(lien));
  }
  modifier(champs: Partial<InscriptionEntreprise>, lien?: string | null): Observable<{ message: string; dossier: DossierKyc }> {
    return this.http.put<{ message: string; dossier: DossierKyc }>(this.dossier(lien), champs);
  }
  /** Dépôt d'une pièce, avec la progression de l'envoi */
  deposer(type: string, fichier: File, lien?: string | null): Observable<HttpEvent<{ message: string; document: DocumentKyc }>> {
    const fd = new FormData();
    fd.append('fichier', fichier, fichier.name);
    return this.http.post<{ message: string; document: DocumentKyc }>(`${this.dossier(lien)}/documents/${type}`, fd, { reportProgress: true, observe: 'events' });
  }
  retirer(type: string, lien?: string | null): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.dossier(lien)}/documents/${type}`);
  }
  maPiece(type: string, lien?: string | null): Observable<Blob> {
    return this.http.get(`${this.dossier(lien)}/documents/${type}`, { responseType: 'blob' });
  }
  soumettre(lien?: string | null): Observable<{ message: string; dossier: DossierKyc }> {
    return this.http.post<{ message: string; dossier: DossierKyc }>(`${this.dossier(lien)}/soumettre`, {});
  }

  // ---------- Back-office ----------
  dossierAdmin(userId: string | number): Observable<DossierKyc> {
    return this.http.get<DossierKyc>(`${this.api}/admin/entreprises/${userId}/dossier`);
  }
  pieceAdmin(userId: string | number, type: string): Observable<Blob> {
    return this.http.get(`${this.api}/admin/entreprises/${userId}/documents/${type}`, { responseType: 'blob' });
  }
  verifierPiece(userId: string | number, type: string, statut: 'conforme' | 'non_conforme', commentaire: string | null): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.api}/admin/entreprises/${userId}/documents/${type}`, { statut, commentaire });
  }
  demanderComplements(userId: string | number, message: string | null): Observable<{ message: string; email_envoye: boolean }> {
    return this.http.post<{ message: string; email_envoye: boolean }>(`${this.api}/admin/entreprises/${userId}/completer`, { message });
  }
}
