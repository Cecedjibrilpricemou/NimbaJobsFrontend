import { inject, Injectable, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ConversationPublique, MessageDetail, NouveauMessage, PageMessages, StatutMessage } from '../../models/message-model/message-model';

/** Messagerie de contact : formulaire de l'accueil, boîte de l'équipe, conversation du visiteur */
@Injectable({
  providedIn: 'root'
})
export class Messagesservice {
  private httpclient = inject(HttpClient);
  private urlbase = environment.API_BASE;

  /** Pastille « Messages » du menu admin */
  readonly nonLus = signal(0);

  sendmessage(data: NouveauMessage): Observable<{ success: boolean; message: string }> {
    return this.httpclient.post<{ success: boolean; message: string }>(`${this.urlbase}/envoyer-message`, data);
  }

  /* ---------------- Équipe (admin) ---------------- */

  liste(filtres: { statut?: StatutMessage | 'actifs' | 'tous'; q?: string; page?: number } = {}): Observable<PageMessages> {
    let params = new HttpParams();
    if (filtres.statut) params = params.set('statut', filtres.statut);
    if (filtres.q?.trim()) params = params.set('q', filtres.q.trim());
    if (filtres.page && filtres.page > 1) params = params.set('page', filtres.page);
    return this.httpclient.get<PageMessages>(`${this.urlbase}/messages`, { params });
  }

  chargerNonLus(): void {
    this.httpclient.get<{ non_lus: number }>(`${this.urlbase}/messages/non-lus`).subscribe({
      next: (r) => this.nonLus.set(r.non_lus),
      error: () => this.nonLus.set(0),
    });
  }

  detail(id: number): Observable<{ data: MessageDetail }> {
    return this.httpclient.get<{ data: MessageDetail }>(`${this.urlbase}/messages/${id}`).pipe(tap(() => this.chargerNonLus()));
  }

  repondre(id: number, contenu: string): Observable<{ message: string; email_envoye: boolean; data: MessageDetail }> {
    return this.httpclient.post<{ message: string; email_envoye: boolean; data: MessageDetail }>(`${this.urlbase}/messages/${id}/reponses`, { contenu });
  }

  changerStatut(id: number, statut: StatutMessage): Observable<{ message: string; data: MessageDetail }> {
    return this.httpclient.put<{ message: string; data: MessageDetail }>(`${this.urlbase}/messages/${id}/statut`, { statut })
      .pipe(tap(() => this.chargerNonLus()));
  }

  supprimer(id: number): Observable<{ message: string }> {
    return this.httpclient.delete<{ message: string }>(`${this.urlbase}/messages/${id}`).pipe(tap(() => this.chargerNonLus()));
  }

  /* ---------------- Visiteur (lien reçu par email) ---------------- */

  conversation(jeton: string): Observable<ConversationPublique> {
    return this.httpclient.get<ConversationPublique>(`${this.urlbase}/public/messages/${jeton}`);
  }

  repondreVisiteur(jeton: string, contenu: string): Observable<ConversationPublique & { message: string }> {
    return this.httpclient.post<ConversationPublique & { message: string }>(`${this.urlbase}/public/messages/${jeton}`, { contenu });
  }
}
