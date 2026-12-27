import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** « Nos formules » : ce que donne chaque formule (null = illimité) */
export interface AvantagesFormule {
  formule: 'gratuit' | 'pro' | 'entreprise';
  offres_ouvertes: number | null;
  membres: number;
  historique_jours: number | null;
  export_historique: boolean;
  credits_par_mois: number;
  roles_personnalises: boolean;
  /** Lot 6.1 : modèles de messages (Gratuit 3, pass 20) */
  modeles_messages?: number;
}

export interface PrixPass { formule: 'pro' | 'entreprise' | 'cabinet'; mois: number; prix: number; credits_inclus: number }
export interface PackCredits { credits: number; prix: number }

/** Tarifs publics : jamais de numéro de paiement (visibles une fois connecté) */
export interface TarifsPublics {
  formules: AvantagesFormule[];
  /** Vide si aucun prix n'est fixé dans le back-office */
  pass: PrixPass[];
  packs: PackCredits[];
  devise: string;
  validite_credits_mois: number;
  operateurs: { orange_money: boolean; mtn: boolean };
}

@Injectable({ providedIn: 'root' })
export class TarifsService {
  private http = inject(HttpClient);

  charger(): Observable<TarifsPublics> {
    return this.http.get<TarifsPublics>(`${environment.API_BASE}/public/tarifs`);
  }
}
