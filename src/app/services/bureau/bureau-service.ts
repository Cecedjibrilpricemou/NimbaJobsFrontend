import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Lot 8.1 « NimbaJobs Bureau » : clients (sans compte) et dossiers */
export type StatutDossier = 'ouvert' | 'en_attente' | 'termine' | 'archive';
export type TypeClient = 'personne' | 'entreprise';

export interface ClientBureau {
  id: number;
  nom: string;
  type: TypeClient;
  telephone: string | null;
  email: string | null;
  adresse: string | null;
  note: string | null;
  dossiers_count?: number;
  dossiers_en_cours_count?: number;
  created_at?: string;
}

/** absent_jusqu_au : lot 9, date de retour quand la personne est absente aujourd'hui */
export interface MembreEquipe { id: number; nom: string; role: string; absent_jusqu_au?: string | null }

/** Lot 9 : absences et tableau du patron */
export interface AbsenceBureau {
  id: number;
  personne: { id: number; nom: string };
  du: string;
  au: string;
  motif: string;
  note: string | null;
  remplacant: { id: number; nom: string } | null;
  en_cours: boolean;
  passee: boolean;
}

export interface ReponseAbsences {
  absences: AbsenceBureau[];
  motifs: Record<string, string>;
  equipe: MembreEquipe[];
  moi: number;
  pour_tous: boolean;
}

export interface SaisieAbsence {
  user_id?: number;
  du: string;
  au: string;
  motif: string;
  note?: string | null;
  remplacant_id?: number | null;
}

export interface PersonneTableau {
  id: number;
  nom: string;
  role: string;
  dossiers_en_cours: number;
  dossiers_en_retard: number;
  taches_a_faire: number;
  taches_en_retard: number;
  clients_seul: number;
  part: number;
  absence: { du: string; au: string; remplacant: string | null } | null;
}

export interface TableauBureau {
  totaux: {
    dossiers_en_cours: number; dossiers_en_retard: number; dossiers_sans_responsable: number;
    taches_a_faire: number; taches_en_retard: number; taches_sans_personne: number;
    clients: number; absents_aujourdhui: number;
  };
  personnes: PersonneTableau[];
  dependance: { score: number | null; niveau: 'seul' | 'peu' | 'faible' | 'moyen' | 'fort'; personne: { id: number; nom: string } | null; clients_seul: number };
}

export interface DossierBureau {
  id: number;
  numero: number;
  titre: string;
  statut: StatutDossier;
  client: { id: number; nom: string } | null;
  responsable: { id: number; nom: string; actif: boolean } | null;
  echeance: string | null;
  en_retard: boolean;
  termine_le: string | null;
  modifie_le: string | null;
  // Détail seulement
  description?: string | null;
  client_detail?: ClientBureau | null;
  cree_le?: string | null;
}

export interface ContexteDossiers {
  statuts: Record<StatutDossier, string>;
  equipe: MembreEquipe[];
  /** null = pas de limite (pass) */
  limite: number | null;
  en_cours: number;
  /** Personne connectée (responsable proposé par défaut) */
  moi: number;
}

export interface SaisieDossier {
  titre?: string;
  description?: string | null;
  client_id?: number | null;
  responsable_id?: number | null;
  echeance?: string | null;
  statut?: StatutDossier;
  /** Lot 8.3 : « pret:cle » ou « perso:id » (création seulement) */
  modele?: string | null;
}

export type SaisieClient = Partial<Pick<ClientBureau, 'nom' | 'type' | 'telephone' | 'email' | 'adresse' | 'note'>>;

export const LIBELLES_STATUT_DOSSIER: Record<StatutDossier, string> = {
  ouvert: 'Ouvert', en_attente: 'En attente', termine: 'Terminé', archive: 'Archivé',
};

/** Lot 8.2 : documents privés des dossiers */
export interface VersionDocument { numero: number; taille: number; par_client: boolean; ajoute_par: string; ajoute_le: string | null }

export interface DocumentBureau {
  id: number;
  nom: string;
  version: number;
  taille: number;
  par_client: boolean;
  ajoute_par: string | null;
  modifie_le: string | null;
  corbeille_le: string | null;
  versions: VersionDocument[];
  // Corbeille seulement
  dossier?: { id: number; libelle: string };
  mis_par?: string | null;
  taille_totale?: number;
}

export interface Stockage { utilise: number; limite: number }
export interface LienDepot { expire_le: string; depots: number; max: number }

export interface ReponseDocuments {
  documents: DocumentBureau[];
  stockage: Stockage;
  lien_depot: LienDepot | null;
  proprietaire: boolean;
}

/** Lot 8.3 : tâches et modèles de dossier */
export interface TacheBureau {
  id: number;
  titre: string;
  note: string | null;
  dossier: { id: number; libelle: string; statut: StatutDossier } | null;
  assigne: { id: number; nom: string; actif: boolean } | null;
  echeance: string | null;
  en_retard: boolean;
  fait: boolean;
  fait_le: string | null;
  fait_par: string | null;
}

export interface SaisieTache { titre?: string; note?: string | null; dossier_id?: number | null; assigne_id?: number | null; echeance?: string | null }

export interface TacheModele { titre: string; jours: number | null }

export interface ModeleDossier {
  cle: string;
  id?: number;
  nom: string;
  secteur: string | null;
  secteur_libelle: string | null;
  description: string | null;
  taches: TacheModele[];
}

export interface ReponseModeles {
  prets: ModeleDossier[];
  perso: ModeleDossier[];
  secteurs: Record<string, string>;
  peut_personnaliser: boolean;
  max: number;
}

export interface SaisieModele { nom: string; description: string | null; taches: TacheModele[] }

/** Page publique de dépôt (client sans compte) */
export interface InfosDepot { entreprise: string; client: string | null; expire_le: string; restants: number; formats: string; taille_max_mo: number }

export const EXTENSIONS_DOCUMENT = ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx', 'xls', 'xlsx'];
export const ACCEPT_DOCUMENT = EXTENSIONS_DOCUMENT.map((e) => '.' + e).join(',');
export const TAILLE_MAX_DOCUMENT = 10 * 1024 * 1024;

/** Erreur à afficher avant l'envoi (format ou taille), sinon null */
export function refusFichier(f: File): string | null {
  const ext = (f.name.split('.').pop() ?? '').toLowerCase();
  if (!EXTENSIONS_DOCUMENT.includes(ext)) return 'Formats acceptés : PDF, JPG, PNG, Word ou Excel.';
  if (f.size > TAILLE_MAX_DOCUMENT) return 'Le fichier ne doit pas dépasser 10 Mo.';
  return null;
}

/** Taille lisible : « 850 Ko », « 2,4 Mo », « 1,2 Go » */
export function tailleLisible(octets: number): string {
  const ko = octets / 1024;
  if (ko < 1024) return `${Math.max(1, Math.round(ko))} Ko`;
  const mo = ko / 1024;
  if (mo < 1024) return `${mo.toFixed(mo < 10 ? 1 : 0).replace('.', ',')} Mo`;
  return `${(mo / 1024).toFixed(1).replace('.', ',')} Go`;
}

@Injectable({ providedIn: 'root' })
export class BureauService {
  private http = inject(HttpClient);
  private api = `${environment.API_BASE}/bureau`;

  dossiers(filtres: { statut?: string; responsable?: string; client_id?: number; q?: string } = {}):
    Observable<{ dossiers: DossierBureau[] } & ContexteDossiers> {
    let params = new HttpParams();
    for (const [cle, valeur] of Object.entries(filtres)) {
      if (valeur !== undefined && valeur !== null && valeur !== '') params = params.set(cle, String(valeur));
    }
    return this.http.get<{ dossiers: DossierBureau[] } & ContexteDossiers>(`${this.api}/dossiers`, { params });
  }

  dossier(id: number): Observable<{ dossier: DossierBureau } & ContexteDossiers> {
    return this.http.get<{ dossier: DossierBureau } & ContexteDossiers>(`${this.api}/dossiers/${id}`);
  }

  creerDossier(saisie: SaisieDossier): Observable<{ message: string; dossier: DossierBureau }> {
    return this.http.post<{ message: string; dossier: DossierBureau }>(`${this.api}/dossiers`, saisie);
  }

  modifierDossier(id: number, saisie: SaisieDossier): Observable<{ message: string; dossier: DossierBureau }> {
    return this.http.put<{ message: string; dossier: DossierBureau }>(`${this.api}/dossiers/${id}`, saisie);
  }

  clients(q = ''): Observable<{ clients: ClientBureau[]; types: TypeClient[] }> {
    const params = q ? new HttpParams().set('q', q) : undefined;
    return this.http.get<{ clients: ClientBureau[]; types: TypeClient[] }>(`${this.api}/clients`, { params });
  }

  client(id: number): Observable<{ client: ClientBureau; dossiers: DossierBureau[] }> {
    return this.http.get<{ client: ClientBureau; dossiers: DossierBureau[] }>(`${this.api}/clients/${id}`);
  }

  creerClient(saisie: SaisieClient): Observable<{ message: string; client: ClientBureau }> {
    return this.http.post<{ message: string; client: ClientBureau }>(`${this.api}/clients`, saisie);
  }

  modifierClient(id: number, saisie: SaisieClient): Observable<{ message: string; client: ClientBureau }> {
    return this.http.put<{ message: string; client: ClientBureau }>(`${this.api}/clients/${id}`, saisie);
  }

  supprimerClient(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.api}/clients/${id}`);
  }

  // Lot 8.2 : documents
  documents(dossierId: number): Observable<ReponseDocuments> {
    return this.http.get<ReponseDocuments>(`${this.api}/dossiers/${dossierId}/documents`);
  }

  ajouterDocument(dossierId: number, fichier: File): Observable<{ message: string; document: DocumentBureau; stockage: Stockage }> {
    const donnees = new FormData();
    donnees.append('fichier', fichier);
    return this.http.post<{ message: string; document: DocumentBureau; stockage: Stockage }>(`${this.api}/dossiers/${dossierId}/documents`, donnees);
  }

  telechargerDocument(id: number, version?: number): Observable<Blob> {
    const params = version ? new HttpParams().set('version', version) : undefined;
    return this.http.get(`${this.api}/documents/${id}/telecharger`, { params, responseType: 'blob' });
  }

  mettreALaCorbeille(id: number): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.api}/documents/${id}/corbeille`, {});
  }

  restaurerDocument(id: number): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(`${this.api}/documents/${id}/restaurer`, {});
  }

  supprimerDocument(id: number): Observable<{ message: string; stockage: Stockage }> {
    return this.http.delete<{ message: string; stockage: Stockage }>(`${this.api}/documents/${id}`);
  }

  corbeille(): Observable<{ documents: DocumentBureau[]; stockage: Stockage; proprietaire: boolean }> {
    return this.http.get<{ documents: DocumentBureau[]; stockage: Stockage; proprietaire: boolean }>(`${this.api}/corbeille`);
  }

  creerLienDepot(dossierId: number): Observable<{ message: string; url: string; lien_depot: LienDepot }> {
    return this.http.post<{ message: string; url: string; lien_depot: LienDepot }>(`${this.api}/dossiers/${dossierId}/lien-depot`, {});
  }

  desactiverLienDepot(dossierId: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.api}/dossiers/${dossierId}/lien-depot`);
  }

  // Lot 8.3 : tâches
  taches(filtres: { dossier_id?: number; assigne?: string; etat?: string } = {}): Observable<{ taches: TacheBureau[]; equipe: MembreEquipe[]; moi: number }> {
    let params = new HttpParams();
    for (const [cle, valeur] of Object.entries(filtres)) {
      if (valeur !== undefined && valeur !== '') params = params.set(cle, String(valeur));
    }
    return this.http.get<{ taches: TacheBureau[]; equipe: MembreEquipe[]; moi: number }>(`${this.api}/taches`, { params });
  }

  creerTache(saisie: SaisieTache): Observable<{ message: string; tache: TacheBureau }> {
    return this.http.post<{ message: string; tache: TacheBureau }>(`${this.api}/taches`, saisie);
  }

  modifierTache(id: number, saisie: SaisieTache): Observable<{ message: string; tache: TacheBureau }> {
    return this.http.put<{ message: string; tache: TacheBureau }>(`${this.api}/taches/${id}`, saisie);
  }

  cocherTache(id: number, fait: boolean): Observable<{ message: string; tache: TacheBureau }> {
    return this.http.put<{ message: string; tache: TacheBureau }>(`${this.api}/taches/${id}/fait`, { fait });
  }

  supprimerTache(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.api}/taches/${id}`);
  }

  // Lot 8.3 : modèles
  modeles(): Observable<ReponseModeles> {
    return this.http.get<ReponseModeles>(`${this.api}/modeles`);
  }

  creerModele(saisie: SaisieModele): Observable<{ message: string; modele: ModeleDossier }> {
    return this.http.post<{ message: string; modele: ModeleDossier }>(`${this.api}/modeles`, saisie);
  }

  modifierModele(id: number, saisie: SaisieModele): Observable<{ message: string; modele: ModeleDossier }> {
    return this.http.put<{ message: string; modele: ModeleDossier }>(`${this.api}/modeles/${id}`, saisie);
  }

  supprimerModele(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.api}/modeles/${id}`);
  }

  // Lot 9 : absences et tableau du patron
  absences(): Observable<ReponseAbsences> {
    return this.http.get<ReponseAbsences>(`${this.api}/absences`);
  }

  declarerAbsence(saisie: SaisieAbsence): Observable<{ message: string; absence: AbsenceBureau }> {
    return this.http.post<{ message: string; absence: AbsenceBureau }>(`${this.api}/absences`, saisie);
  }

  annulerAbsence(id: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.api}/absences/${id}`);
  }

  tableau(): Observable<TableauBureau> {
    return this.http.get<TableauBureau>(`${this.api}/tableau`);
  }

  // Page publique du client (sans connexion)
  infosDepot(jeton: string): Observable<InfosDepot> {
    return this.http.get<InfosDepot>(`${environment.API_BASE}/public/depot/${jeton}`);
  }

  deposer(jeton: string, fichier: File): Observable<{ message: string; fichier: { nom: string; taille: number }; restants: number }> {
    const donnees = new FormData();
    donnees.append('fichier', fichier);
    return this.http.post<{ message: string; fichier: { nom: string; taille: number }; restants: number }>(`${environment.API_BASE}/public/depot/${jeton}`, donnees);
  }
}
