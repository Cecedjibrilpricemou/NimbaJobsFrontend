import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Lot 11.2 : formule candidat Plus (jamais de priorité dans les candidatures) */
export interface StatsPlus {
  jours: number;
  apparitions_cvtheque: number;
  contacts_recus: number;
  candidatures_ouvertes: number;
  candidatures_envoyees: number;
}

export interface EtatPlus {
  actif: boolean;
  plus: { debut_le: string; fin_le: string; origine: 'paiement' | 'parrainage' | 'offert' } | null;
  demande: { reference: string; mois: number; montant: number; devise: string; operateur: string; le: string } | null;
  refus: { reference: string; motif: string } | null;
  tarifs: {
    prix: { mois: number; prix: number }[];
    devise: string;
    paiement: { orange_money: string | null; mtn: string | null; titulaire: string | null };
  };
  stats: StatsPlus | null;
  message?: string;
}

export interface SuiviParrainage {
  organisation: string;
  places: number;
  utilisees: number;
  actives: number;
  mois: number;
  ouvert: boolean;
  expire_le: string | null;
  resultats: { candidatures: number; ouvertes: number; entretiens: number; acceptees: number } | null;
  seuil: number;
}

export interface PersonnePlus {
  id: number;
  mois: number;
  origine: string;
  reference: string | null;
  operateur: string | null;
  numero_transaction: string | null;
  montant: number | null;
  devise: string | null;
  debut_le: string | null;
  fin_le: string | null;
  created_at: string;
  user: { id: number; email: string; profile: { prenom: string | null; nom: string | null } | null } | null;
  parrainage: { id: number; nom_organisation: string } | null;
}

export interface Parrainage {
  id: number;
  nom_organisation: string;
  type: 'ong' | 'ecole' | 'autre';
  email_contact: string | null;
  places: number;
  mois: number;
  code: string;
  jeton_suivi: string;
  expire_le: string | null;
  actif: boolean;
  utilisees?: number;
}

export type OngletPlus = 'demandes' | 'actifs' | 'parrainages';

export interface ListePlusAdmin {
  onglet: OngletPlus;
  compteurs: Record<OngletPlus, number>;
  lignes: (PersonnePlus | Parrainage)[];
}

export interface SaisieParrainage {
  nom_organisation: string;
  type: string;
  email_contact: string | null;
  places: number;
  mois: number;
  expire_le: string | null;
}

@Injectable({ providedIn: 'root' })
export class PlusService {
  private http = inject(HttpClient);
  private api = environment.API_BASE;

  etat(): Observable<EtatPlus> {
    return this.http.get<EtatPlus>(`${this.api}/plus`);
  }

  utiliserCode(code: string): Observable<EtatPlus> {
    return this.http.post<EtatPlus>(`${this.api}/plus/code`, { code });
  }

  declarer(mois: number, operateur: string, numero_transaction: string): Observable<EtatPlus> {
    return this.http.post<EtatPlus>(`${this.api}/plus/demande`, { mois, operateur, numero_transaction });
  }

  suivi(jeton: string): Observable<SuiviParrainage> {
    return this.http.get<SuiviParrainage>(`${this.api}/public/parrainages/${encodeURIComponent(jeton)}`);
  }

  /* ---------- Admin ---------- */

  liste(onglet: OngletPlus): Observable<ListePlusAdmin> {
    return this.http.get<ListePlusAdmin>(`${this.api}/admin/plus`, { params: new HttpParams().set('onglet', onglet) });
  }

  valider(id: number): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.api}/admin/plus/${id}/valider`, {});
  }

  refuser(id: number, motif: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.api}/admin/plus/${id}/refuser`, { motif });
  }

  creerParrainage(saisie: SaisieParrainage): Observable<{ message: string; parrainage: Parrainage }> {
    return this.http.post<{ message: string; parrainage: Parrainage }>(`${this.api}/admin/parrainages`, saisie);
  }

  modifierParrainage(id: number, valeurs: Partial<SaisieParrainage & { actif: boolean }>): Observable<{ message: string; parrainage: Parrainage }> {
    return this.http.put<{ message: string; parrainage: Parrainage }>(`${this.api}/admin/parrainages/${id}`, valeurs);
  }
}
