import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DecisionModeration, MotifSignalement } from '../../shared/signalement';

/** Un signalement tel que l'admin le voit */
export interface SignalementAdmin {
  id: number;
  motif: MotifSignalement;
  libelle: string;
  precision: string | null;
  statut: 'en_attente' | 'traite';
  auteur: string | null;
  created_at: string;
}

/** Une offre à vérifier (ou déjà décidée) dans la page admin « Signalements » */
export interface OffreAModerer {
  id: number;
  titre: string;
  type: string | null;
  description: string;
  recruteur: string | null;
  entreprise: { id: number; user_id: number; statut: string; offres_retirees: number; signalements_recus: number } | null;
  /** Lot A3.2 : petit boulot publié par un particulier */
  particulier?: { id: number; nom: string | null; email: string | null; bloque: boolean; premiere_mission: boolean } | null;
  moderation: 'publiee' | 'en_verification' | 'retiree';
  moderation_motif: string | null;
  moderation_decision: DecisionModeration | null;
  moderation_decide_le: string | null;
  created_at: string;
  signalements: SignalementAdmin[];
}

/**
 * Lot Confiance : signaler une offre (personne connectée) et, pour l'admin,
 * vérifier les offres signalées ou détectées, et gérer la liste des signaux d'arnaque.
 */
@Injectable({ providedIn: 'root' })
export class SignalementService {
  private http = inject(HttpClient);
  private urlbase = environment.API_BASE;

  signaler(offreId: number, motif: MotifSignalement, precision: string | null): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.urlbase}/offres/${offreId}/signaler`, { motif, precision });
  }

  aTraiter(vue: 'a_traiter' | 'traitees'): Observable<{ offres: OffreAModerer[] }> {
    const params: Record<string, string> = vue === 'traitees' ? { vue: 'traitees' } : {};
    return this.http.get<{ offres: OffreAModerer[] }>(`${this.urlbase}/admin/signalements`, { params });
  }

  decider(offreId: number, decision: DecisionModeration, motif: string | null): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.urlbase}/admin/signalements/${offreId}/decision`, { decision, motif });
  }

  signaux(): Observable<{ signaux: string[]; defauts: string[] }> {
    return this.http.get<{ signaux: string[]; defauts: string[] }>(`${this.urlbase}/admin/signaux-arnaque`);
  }

  enregistrerSignaux(signaux: string[]): Observable<{ message: string; signaux: string[] }> {
    return this.http.put<{ message: string; signaux: string[] }>(`${this.urlbase}/admin/signaux-arnaque`, { signaux });
  }
}
