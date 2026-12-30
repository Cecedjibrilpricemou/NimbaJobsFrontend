import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, finalize, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ConfigurationApplication, DemandeOtp, DroitsEntreprise, InscriptionGoogle, LoginUser, MonCompte, PermissionEntreprise, TokenUser } from '../../models/user/user-model';
import { pageConnexionDuRole } from '../../shared/connexion';
import { stockage } from '../../shared/stockage';

/** Clés utilisées dans le localStorage (centralisées pour éviter les fautes). */
const CLES = {
  token: 'token_key',
  role: 'user_role',
  email: 'user_email',
  expiration: 'token_expires_at',
  statutEntreprise: 'statut_entreprise',
  cguAAccepter: 'cgu_a_accepter',
  droits: 'droits_entreprise',
} as const;

/** Informations de session conservées côté navigateur. */
export interface Session {
  email: string;
  role: string;
}

/**
 * Service d'authentification.
 *
 * Corrections lot 3 :
 *  - l'email n'était gardé qu'en mémoire : après un simple F5 il était perdu
 *    et le formulaire "Postuler" renvoyait vers la connexion. Tout est
 *    maintenant persisté dans le localStorage ;
 *  - la date d'expiration du token (renvoyée par l'API) est enregistrée :
 *    une session expirée est détectée avant même d'appeler l'API ;
 *  - "session" est un signal : les composants (menu, tableau de bord)
 *    se mettent à jour automatiquement à la connexion / déconnexion.
 *
 * Les méthodes historiques (getToken, getAuthHeaders, setToken, setRole,
 * clearSession) sont conservées pour ne pas casser les autres écrans.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private httpClient = inject(HttpClient);
  private router = inject(Router);
  private apiUrl = environment.API_BASE;

  /** Session courante (null si déconnecté). */
  private readonly _session = signal<Session | null>(this.lireSession());
  readonly session = this._session.asReadonly();
  readonly estConnecte = computed(() => this._session() !== null);

  /**
   * Connexion, étape 1 : vérifie le mot de passe. L'API ne renvoie pas
   * encore de jeton mais un "challenge" : un code à 6 chiffres est envoyé
   * par email (double authentification).
   */
  loginUser(user: LoginUser): Observable<DemandeOtp> {
    return this.httpClient.post<DemandeOtp>(`${this.apiUrl}/login`, user);
  }

  /** Connexion, étape 2 : le code reçu par email ouvre la session. */
  verifierOtp(challenge: string, code: string): Observable<TokenUser> {
    return this.httpClient.post<TokenUser>(`${this.apiUrl}/login/otp/verifier`, { challenge, code }).pipe(
      // Entreprise pas encore validée : email vérifié, mais aucune session
      tap((reponse) => { if (reponse.access_token) this.ouvrirSession(reponse); })
    );
  }

  /** Admins : QR code de la première connexion avec l'application d'authentification. */
  configurerApplication(challenge: string): Observable<ConfigurationApplication> {
    return this.httpClient.post<ConfigurationApplication>(`${this.apiUrl}/login/application/configurer`, { challenge });
  }

  /** Demande un nouveau code (possible après 60 s). */
  renvoyerOtp(challenge: string): Observable<{ message: string; expire_dans: number; renvoi_dans: number; renvois_restants: number }> {
    return this.httpClient.post<{ message: string; expire_dans: number; renvoi_dans: number; renvois_restants: number }>(
      `${this.apiUrl}/login/otp/renvoyer`, { challenge }
    );
  }

  /* ---------- Connexion et inscription avec Google ---------- */

  /** Retour de Google : le code à usage unique ouvre la session (entreprise non validée : aucune session). */
  connexionGoogle(code: string, espace: 'candidat' | 'pro'): Observable<TokenUser> {
    return this.httpClient.post<TokenUser>(`${this.apiUrl}/auth/google/connexion`, { code, espace }).pipe(
      tap((reponse) => { if (reponse.access_token) this.ouvrirSession(reponse); })
    );
  }

  /** Ce que Google a donné, pour pré-remplir l'inscription. */
  inscriptionGoogle(code: string): Observable<InscriptionGoogle> {
    return this.httpClient.get<InscriptionGoogle>(`${this.apiUrl}/auth/google/inscription/${encodeURIComponent(code)}`);
  }

  /** Inscription candidat terminée avec Google : l'API renvoie directement la session. */
  sessionApresInscription(reponse: TokenUser): void {
    if (reponse.access_token) this.ouvrirSession(reponse);
  }

  /** Mon compte : Google relié, mot de passe choisi ou non. */
  monCompte(): Observable<MonCompte> {
    return this.httpClient.get<MonCompte>(`${this.apiUrl}/me`);
  }

  detacherGoogle(): Observable<{ message: string }> {
    return this.httpClient.delete<{ message: string }>(`${this.apiUrl}/compte/google`);
  }

  /** Enregistre token, rôle, email et date d'expiration. */
  private ouvrirSession(reponse: TokenUser): void {
    this.setToken(reponse.access_token);
    this.setRole(reponse.role);
    stockage.setItem(CLES.email, reponse.email);
    // expires_in est en secondes -> on stocke l'instant d'expiration (ms)
    const dureeMs = Number(reponse.expires_in) * 1000;
    stockage.setItem(CLES.expiration, String(Date.now() + dureeMs));
    this.majStatutEntreprise(reponse.statut_entreprise ?? null);
    this.majConditions(!!reponse.cgu_a_accepter);
    this.majDroits(reponse.droits ?? null);
    this._session.set({ email: reponse.email, role: reponse.role });
  }

  /**
   * Lot 4.1 : rôle et permissions dans l'entreprise. Sert au menu et aux
   * boutons ; l'API vérifie de toute façon chaque action.
   */
  private readonly _droits = signal<DroitsEntreprise | null>(this.lireDroits());
  readonly droits = this._droits.asReadonly();
  readonly lectureSeule = computed(() => !!this._droits()?.lecture_seule);
  /** Lot C1 : compte cabinet (pages Mandats) */
  readonly estCabinet = computed(() => !!this._droits()?.cabinet);

  /** Sans droits connus (ancienne session), tout est affiché comme avant */
  peut(permission: PermissionEntreprise): boolean {
    const d = this._droits();
    return !d || d.permissions.includes(permission);
  }

  /** Peut agir (permission et pas en lecture seule) */
  peutAgir(permission: PermissionEntreprise): boolean {
    return this.peut(permission) && !this.lectureSeule();
  }

  majDroits(droits: DroitsEntreprise | null): void {
    if (droits) stockage.setItem(CLES.droits, JSON.stringify(droits));
    else stockage.removeItem(CLES.droits);
    this._droits.set(droits);
  }

  chargerDroits(): void {
    this.httpClient.get<DroitsEntreprise>(`${this.apiUrl}/entreprise/me/droits`).subscribe({ next: (d) => this.majDroits(d), error: () => {} });
  }

  private lireDroits(): DroitsEntreprise | null {
    try {
      const brut = stockage.getItem(CLES.droits);
      return brut ? (JSON.parse(brut) as DroitsEntreprise) : null;
    } catch {
      return null;
    }
  }

  /**
   * KYC : statut du dossier de l'entreprise connectée. Tant qu'il n'est pas
   * "valider", l'espace entreprise se limite à "Mon dossier" (simple confort
   * d'affichage : l'API refuse de toute façon les actions réservées).
   */
  private readonly _statutEntreprise = signal<string | null>(stockage.getItem(CLES.statutEntreprise));
  readonly statutEntreprise = this._statutEntreprise.asReadonly();
  readonly entrepriseValidee = computed(() => this._statutEntreprise() === 'valider');

  /** Conditions d'utilisation à accepter avant de continuer (fenêtre dans l'espace connecté) */
  private readonly _conditions = signal<boolean>(stockage.getItem(CLES.cguAAccepter) === '1');
  readonly conditionsAAccepter = this._conditions.asReadonly();

  majConditions(aAccepter: boolean): void {
    if (aAccepter) stockage.setItem(CLES.cguAAccepter, '1');
    else stockage.removeItem(CLES.cguAAccepter);
    this._conditions.set(aAccepter);
  }

  accepterConditions(): Observable<{ message: string }> {
    return this.httpClient.post<{ message: string }>(`${this.apiUrl}/compte/conditions`, { cgu: true }).pipe(
      tap(() => this.majConditions(false))
    );
  }

  /** Toutes les données du compte (fichier JSON) */
  exporterDonnees(): Observable<Blob> {
    return this.httpClient.get(`${this.apiUrl}/compte/export`, { responseType: 'blob' });
  }

  /** Suppression définitive du compte : mot de passe demandé, ou l'email recopié (compte Google sans mot de passe) */
  supprimerCompte(password: string, parEmail = false): Observable<{ message: string }> {
    return this.httpClient.delete<{ message: string }>(`${this.apiUrl}/compte`, { body: parEmail ? { confirmation: password } : { password } });
  }

  majStatutEntreprise(statut: string | null): void {
    if (statut) stockage.setItem(CLES.statutEntreprise, statut);
    else stockage.removeItem(CLES.statutEntreprise);
    this._statutEntreprise.set(statut);
  }

  /**
   * Déconnexion : prévient l'API puis nettoie la session.
   * La session locale est nettoyée MÊME si l'appel échoue (token déjà expiré,
   * API injoignable...) : avant, une erreur laissait l'utilisateur "connecté".
   */
  logout(): Observable<unknown> {
    return this.httpClient.post(`${this.apiUrl}/logout`, {}).pipe(
      finalize(() => this.clearSession())
    );
  }

  /** Déconnexion locale + redirection (utilisée quand la session expire). */
  terminerSession(raison: 'expiree' | 'deconnexion' = 'deconnexion'): void {
    const page = pageConnexionDuRole(this.getRole()); // portail du rôle, lu avant l'effacement
    this.clearSession();
    this.router.navigate([page], {
      queryParams: raison === 'expiree' ? { session: 'expiree' } : {},
    });
  }

  /** Vrai si un token existe et n'est pas expiré. */
  estAuthentifie(): boolean {
    const token = stockage.getItem(CLES.token);
    if (!token) return false;
    const expiration = Number(stockage.getItem(CLES.expiration));
    // Pas de date enregistrée (ancienne session) : on laisse l'API trancher
    return !expiration || Date.now() < expiration;
  }

  // ------------------------------------------------------------------
  // Accesseurs (API historique conservée)
  // ------------------------------------------------------------------
  setRole(role: string): void {
    stockage.setItem(CLES.role, role);
  }

  getRole(): string | null {
    return stockage.getItem(CLES.role);
  }

  setToken(token: string): void {
    stockage.setItem(CLES.token, token);
  }

  getToken(): { token_key: string | null } {
    return { token_key: stockage.getItem(CLES.token) };
  }

  /** L'email survit maintenant au rafraîchissement de la page. */
  getEmail(): string {
    return this._session()?.email ?? '';
  }

  /**
   * En-têtes d'authentification. Conservé pour compatibilité, mais devenu
   * inutile : l'intercepteur ajoute déjà le token à chaque requête.
   */
  getAuthHeaders(): { [header: string]: string } {
    const token = stockage.getItem(CLES.token);
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  clearSession(): void {
    Object.values(CLES).forEach((cle) => stockage.removeItem(cle));
    stockage.removeItem('user_id'); // ancienne clé jamais remplie
    this._session.set(null);
    this._statutEntreprise.set(null);
    this._conditions.set(false);
    this._droits.set(null);
  }

  changerMotDePasse(data: { ancien_mot_de_passe?: string; nouveau_mot_de_passe: string }) {
    return this.httpClient.post<{ message: string }>(
      `${this.apiUrl}/utilisateur/changer-mot-de-passe`,
      data
    );
  }

  /** Relit la session depuis le localStorage (au démarrage de l'appli). */
  private lireSession(): Session | null {
    const role = stockage.getItem(CLES.role);
    const email = stockage.getItem(CLES.email);
    return stockage.getItem(CLES.token) && role ? { role, email: email ?? '' } : null;
  }
}
