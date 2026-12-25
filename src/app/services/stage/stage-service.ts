import { AvisAuteur, AvisPublic } from '../avis/avis-service';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Points 5 et 5 bis — dossiers stage / embauche / mission (mêmes adresses pour le candidat et l'entreprise) */
export type StatutStage = 'convention' | 'en_cours' | 'evalue' | 'annule';
export type NatureDossier = 'stage' | 'emploi' | 'mission';

export interface ResumeStage {
  id: number;
  statut: StatutStage;
  nature: NatureDossier;
  type_contrat: string | null;
  offre: { id: number; titre: string; type: string };
  entreprise: { id: number; nom: string; localisation?: string | null };
  stagiaire: { prenom: string | null; nom: string | null; email?: string; telephone?: string | null;
    etablissement?: string | null; filiere?: string | null; niveau_etude?: string | null };
  date_debut: string | null;
  date_fin: string | null;
  valide_entreprise: boolean;
  valide_etudiant: boolean;
  a_faire: string | null;
  created_at: string;
}

export interface ConventionStage {
  type_contrat?: string | null;
  date_debut: string | null;
  date_fin: string | null;
  lieu: string | null;
  horaires: string | null;
  gratification: string | number | null;
  devise: string | null;
  missions: string | null;
  tuteur_nom: string | null;
  tuteur_fonction: string | null;
  tuteur_email: string | null;
  tuteur_telephone: string | null;
}

export interface SuiviStage {
  id: number;
  titre: string;
  contenu: string;
  commentaire: string | null;
  created_at: string;
  commente_le: string | null;
}

export interface EvaluationStage {
  notes: Record<string, number>;
  appreciation: string;
  recommande: boolean;
}

export interface DossierStage extends ResumeStage {
  role: 'etudiant' | 'entreprise';
  convention: ConventionStage;
  champs_manquants: string[];
  valide_entreprise_le: string | null;
  valide_entreprise_par: string | null;
  valide_etudiant_le: string | null;
  suivis: SuiviStage[];
  peut_evaluer: boolean;
  date_fin_effective: string | null;
  evaluation: EvaluationStage | null;
  evalue_le: string | null;
  attestation_code: string | null;
  annule_le: string | null;
  motif_annulation: string | null;
  criteres: Record<string, string>;
  notes: Record<string, string>;
  contrats: string[];
  /** Point 15 : avis sur l'entreprise (le candidat voit le sien ; l'entreprise, l'avis publié) */
  avis: (AvisAuteur & Partial<AvisPublic>) | null;
  peut_donner_avis: boolean;
  criteres_avis: Record<string, string>;
  /** Lot 7.1 : compétences du profil à cocher (entreprise) et compétences confirmées */
  competences_proposees?: string[];
  competences_confirmees?: string[];
  /** Textes propres à la nature : « convention » / « confirmation d'embauche » / « fiche de mission »… */
  libelles: { dossier: string; document: string; document_titre: string; personne: string; responsable: string;
    periode: string; attestation: string; cloture: string };
}

export interface AttestationVerifiee {
  valide: boolean;
  code: string;
  stagiaire: string;
  entreprise: string;
  entreprise_id: number;
  intitule: string;
  type: string;
  nature: NatureDossier;
  document: string;
  type_contrat: string | null;
  date_debut: string;
  date_fin: string;
  emise_le: string;
}

type Reponse = { message: string; stage: DossierStage };

/** Libellés et couleurs des statuts (badges du thème) */
export const STATUTS_STAGE: Record<StatutStage, { libelle: string; icone: string; badge: string }> = {
  convention: { libelle: 'À finaliser', icone: 'ri-file-edit-line', badge: 'badge-statut badge-attente' },
  en_cours: { libelle: 'En cours', icone: 'ri-play-circle-line', badge: 'badge-statut badge-entretien' },
  evalue: { libelle: 'Terminé · attestation disponible', icone: 'ri-award-line', badge: 'badge-statut badge-acceptee' },
  annule: { libelle: 'Annulé', icone: 'ri-close-circle-line', badge: 'badge-statut badge-refusee' },
};

@Injectable({ providedIn: 'root' })
export class StageService {
  private http = inject(HttpClient);
  private url = `${environment.API_BASE}/stages`;

  liste(): Observable<ResumeStage[]> {
    return this.http.get<ResumeStage[]>(this.url);
  }

  lire(id: number): Observable<DossierStage> {
    return this.http.get<DossierStage>(`${this.url}/${id}`);
  }

  enregistrerConvention(id: number, convention: Partial<ConventionStage>): Observable<Reponse> {
    return this.http.put<Reponse>(`${this.url}/${id}/convention`, convention);
  }

  validerConvention(id: number, signataire?: string): Observable<Reponse> {
    return this.http.post<Reponse>(`${this.url}/${id}/convention/valider`, signataire ? { signataire } : {});
  }

  conventionPdf(id: number): Observable<Blob> {
    return this.http.get(`${this.url}/${id}/convention/pdf`, { responseType: 'blob' });
  }

  ajouterSuivi(id: number, titre: string, contenu: string): Observable<Reponse> {
    return this.http.post<Reponse>(`${this.url}/${id}/suivis`, { titre, contenu });
  }

  commenter(id: number, suivi: number, commentaire: string): Observable<Reponse> {
    return this.http.put<Reponse>(`${this.url}/${id}/suivis/${suivi}/commentaire`, { commentaire });
  }

  /** Clôture : évaluation (stage, mission) ou simple fin de contrat (emploi) */
  evaluer(id: number, evaluation: Partial<EvaluationStage> & { date_fin_effective: string; competences?: string[] }): Observable<Reponse> {
    return this.http.post<Reponse>(`${this.url}/${id}/evaluation`, evaluation);
  }

  attestationPdf(id: number): Observable<Blob> {
    return this.http.get(`${this.url}/${id}/attestation/pdf`, { responseType: 'blob' });
  }

  annuler(id: number, motif: string): Observable<Reponse> {
    return this.http.post<Reponse>(`${this.url}/${id}/annuler`, { motif });
  }

  /** Page publique : vérifier une attestation par son code */
  verifier(code: string): Observable<AttestationVerifiee> {
    return this.http.get<AttestationVerifiee>(`${environment.API_BASE}/public/attestations/${encodeURIComponent(code)}`);
  }
}
