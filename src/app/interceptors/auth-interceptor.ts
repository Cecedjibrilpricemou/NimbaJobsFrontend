import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from '../services/Auth/auth-service';
import { NotificationService } from '../services/notification/notification-service';

/**
 * Intercepteur HTTP appliqué à TOUTES les requêtes.
 *
 * 1. Ajoute "Authorization: Bearer <token>" aux appels vers NOTRE API
 *    (jamais vers un site tiers, pour ne pas divulguer le token).
 * 2. Si l'API répond 401 (token expiré ou invalide) alors qu'on était
 *    connecté : la session est fermée et l'utilisateur renvoyé vers la
 *    connexion avec un message. Avant, l'appli restait bloquée en silence.
 * 3. Si l'API répond 429 (trop de tentatives) : message explicite.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const notifications = inject(NotificationService);
  const { token_key } = authService.getToken();
  const versNotreApi = req.url.startsWith(environment.API_BASE);

  const requete =
    token_key && versNotreApi
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token_key}`, Accept: 'application/json' } })
      : req;

  return next(requete).pipe(
    catchError((erreur: HttpErrorResponse) => {
      const estConnexion = req.url.endsWith('/login');

      if (erreur.status === 401 && token_key && !estConnexion) {
        notifications.avertissement('Votre session a expiré, veuillez vous reconnecter.');
        authService.terminerSession('expiree');
      } else if (erreur.status === 403 && erreur.error?.statut_entreprise === 'bloque' && authService.getToken().token_key) {
        // Lot A2 : entreprise bloquée par l'admin -> la session se ferme avec le motif
        notifications.erreur(erreur.error.message ?? 'Votre compte entreprise est bloqué.');
        authService.terminerSession();
      } else if (erreur.status === 403 && erreur.error?.acces_retire && authService.getToken().token_key) {
        // Lot 4.1 : membre retiré par l'entreprise -> la session se ferme tout de suite
        notifications.erreur(erreur.error.message ?? "Votre accès à l'espace de cette entreprise a été retiré.");
        authService.terminerSession();
      } else if (erreur.status === 403 && erreur.error?.compte_bloque && authService.getToken().token_key) {
        // Lot A3.2 : compte candidat bloqué par l'admin -> même chose
        notifications.erreur(erreur.error.message ?? 'Votre compte est bloqué.');
        authService.terminerSession();
      } else if (erreur.status === 403 && erreur.error?.statut_entreprise && authService.getRole() === 'entreprise') {
        // KYC : compte pas (ou plus) validé -> statut mis à jour, retour au dossier
        authService.majStatutEntreprise(erreur.error.statut_entreprise);
      } else if (erreur.status === 429) {
        notifications.erreur('Trop de tentatives. Patientez une minute avant de réessayer.');
      } else if (erreur.status === 0) {
        notifications.erreur("Impossible de joindre le serveur. Vérifiez que l'API est démarrée.");
      }

      return throwError(() => erreur);
    })
  );
};
