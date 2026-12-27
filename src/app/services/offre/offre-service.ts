import { SyntheseAvis } from '../avis/avis-service';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AddOfferResponse, EntrepriseModel, OffreModel, OffreModels, OffreResponse } from '../../models/offre/offre-model';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Reactivite } from '../../shared/reactivite/reactivite';

export interface OffreRecommandee {
  offre: OffreModel & { entreprise_nom?: string | null };
  score: number;
  raisons: string[];
}

export interface DetailReactivite {
  score: Reactivite | null;
  candidatures_comptees: number;
  minimum: number;
  badge_taux: number;
  badge_jours: number;
  mois: number;
}

/** Page publique /offres : critères de recherche (adresse de la page) */
export interface CriteresOffres {
  q?: string;
  type?: string;
  pays?: string;
  ville?: string;
  mode?: string;
  experience?: string;
  expirees?: boolean;
  page?: number;
}

/** Page publique /offres : une page de résultats */
export interface PageOffres {
  data: OffreModel[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  /** Pays et villes des offres visibles, pour les listes de filtres */
  filtres_disponibles: { pays: string[]; villes: string[] };
}

export interface ReponseRecommandations {
  recommandations: OffreRecommandee[];
  alertes_email: boolean;
}


// creation de notre url de base 


@Injectable({
  providedIn: 'root'
})
export class OffreService {
  private urlbase = environment.API_BASE
  // on injecte le httpclient 
  private httpclient = inject(HttpClient)
  /** Point 1 — offres recommandées, calculées par l'API à partir du profil du candidat. */
  recommandations(limite = 4): Observable<ReponseRecommandations> {
    return this.httpclient.get<ReponseRecommandations>(`${this.urlbase}/recommandations`, { params: { limite } });
  }

  /** Point 1 — lien "Ne plus recevoir ces alertes" de l'email (URL signée, sans connexion). */
  desinscrireAlertes(utilisateur: string, signature: string): Observable<{ message: string }> {
    return this.httpclient.post<{ message: string }>(`${this.urlbase}/alertes/desinscription/${encodeURIComponent(utilisateur)}`, {}, { params: { signature } });
  }

  /** Page publique /offres : offres filtrées et paginées par l'API */
  rechercherOffres(criteres: CriteresOffres, parPage = 12): Observable<PageOffres> {
    const params: Record<string, string | number> = { par_page: parPage };
    for (const [cle, valeur] of Object.entries(criteres)) {
      if (valeur === true) params[cle] = 1;
      else if (valeur !== undefined && valeur !== '' && valeur !== false) params[cle] = valeur as string | number;
    }
    return this.httpclient.get<PageOffres>(`${this.urlbase}/offresafficher`, { params });
  }

  getoffreliste(): Observable<OffreModel[]> {
    return this.httpclient.get<OffreModel[]>(`${this.urlbase}/offre`)
  }
  /**
   * Lot 4 — offres de l'entreprise connectée uniquement, avec le nombre de
   * candidatures reçues (avant, "Mes offres" affichait toutes les offres).
   */
  mesOffres(): Observable<OffreModel[]> {
    return this.httpclient.get<OffreModel[]>(`${this.urlbase}/entreprise/me/offres`);
  }

  /** Candidatures reçues pour une offre précise (entreprise propriétaire). */
  candidaturesDeLOffre(id: number): Observable<{ offre: string; candidatures: any[] }> {
    return this.httpclient.get<{ offre: string; candidatures: any[] }>(`${this.urlbase}/offrescandidature/${id}`);
  }

  //ajouter une offre
  AddOffer(data: OffreModel) {
    return this.httpclient.post(`${this.urlbase}/offre`, data, {
      headers: { 'Content-Type': 'application/json' }
    })
  }
  // supprimer une offre 
  deleteOffre(id: string) {
    return this.httpclient.delete(`${this.urlbase}/offre/${id}`)
  }
  /** Lot 2.2 premium : réactivité de l'entreprise connectée (score, ou candidatures qui manquent) */
  maReactivite(): Observable<DetailReactivite> {
    return this.httpclient.get<DetailReactivite>(`${this.urlbase}/entreprise/me/reactivite`);
  }
  /** Lot 2 premium : clôture manuelle et définitive des candidatures */
  cloturerCandidatures(id: string): Observable<{ message: string; offre: OffreModel; en_attente: number }> {
    return this.httpclient.post<{ message: string; offre: OffreModel; en_attente: number }>(`${this.urlbase}/offre/${id}/cloturer`, {});
  }
  getOffresAccueil(): Observable<OffreModel[]> {
    return this.httpclient.get<OffreModel[]>(`${this.urlbase}/offre`);
  }
  //modification, partial renvoi uniquement les champs modifiable
  updateOffre(id: number, data: Partial<OffreModel>): Observable<{ message: string; offre: OffreModel }> {
    return this.httpclient.put<{ message: string; offre: OffreModel }>(`${this.urlbase}/offre/${id}`, data);
  }
  /**
   * Priorité 2 — page publique d'une offre (/offres/:id), accessible sans
   * compte : c'est le lien partagé sur WhatsApp ou LinkedIn.
   * (Avant : on téléchargeait TOUTE la liste pour y chercher une offre.)
   */
  getOffrePublique(id: number): Observable<OffreModel> {
    return this.httpclient.get<OffreModel>(`${this.urlbase}/public/offres/${id}`);
  }

  /** Priorité 2 — page publique d'une entreprise validée et de ses offres. */
  getEntreprisePublique(id: number): Observable<{ entreprise: EntrepriseModel; offres: OffreModel[]; avis?: SyntheseAvis; reactivite?: Reactivite | null }> {
    return this.httpclient.get<{ entreprise: EntrepriseModel; offres: OffreModel[]; avis?: SyntheseAvis; reactivite?: Reactivite | null }>(`${this.urlbase}/public/entreprises/${id}`);
  }

  getOffreById(id: number): Observable<OffreModel> {
    return this.httpclient.get<OffreModel>(`${this.urlbase}/offre/${id}`);
  }
  // afficher une offre
  afficherOffre(id: number): Observable<OffreResponse> {
    return this.httpclient.get<OffreResponse>(`${this.urlbase}/afficher/offre/${id}`);
  }




}
