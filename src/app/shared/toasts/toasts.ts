import { Component, inject } from '@angular/core';
import { NotificationService } from '../../services/notification/notification-service';

/** Affiche les notifications du NotificationService (une seule instance, dans app.html). */
@Component({
  selector: 'app-toasts',
  template: `
    <div class="toasts" aria-live="polite" aria-atomic="true">
      @for (n of notifications.notifications(); track n.id) {
        <div class="toast-item" [class]="'toast-item toast-' + n.type" role="status">
          <i [class]="icones[n.type]" aria-hidden="true"></i>
          <span class="flex-grow-1">{{ n.message }}</span>
          <button type="button" class="btn-fermer" (click)="notifications.fermer(n.id)" aria-label="Fermer">
            <i class="ri-close-line"></i>
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    /* Couleurs de la charte (styles.css : --nj-*), lisibles dans les deux thèmes */
    .toasts { position: fixed; top: 1rem; right: 1rem; z-index: 2000; display: flex; flex-direction: column; gap: .5rem; width: min(380px, calc(100vw - 2rem)); }
    .toast-item { display: flex; align-items: flex-start; gap: .6rem; padding: .85rem 1rem; border-radius: 10px; background: var(--gs-surface);
                  color: var(--nj-encre); box-shadow: 0 8px 24px rgba(10, 21, 18, .18); border: 1px solid var(--nj-bordure);
                  border-left: 4px solid var(--nj-lien); font-size: .95rem;
                  animation: entree .25s ease-out; }
    .toast-item i { font-size: 1.2rem; line-height: 1.3; }
    .toast-succes { border-left-color: var(--nj-succes); } .toast-succes > i { color: var(--nj-succes); }
    .toast-erreur { border-left-color: var(--nj-danger); } .toast-erreur > i { color: var(--nj-danger); }
    .toast-avertissement { border-left-color: var(--nj-or); } .toast-avertissement > i { color: var(--nj-attente); }
    .toast-info > i { color: var(--nj-lien); }
    .btn-fermer { border: 0; background: transparent; color: var(--nj-encre-douce); padding: 0; line-height: 1; }
    .btn-fermer:hover { color: var(--nj-encre); }
    /* Mobile : sous la barre supérieure, pour ne pas masquer le bouton du menu */
    @media (max-width: 991.98px) { .toasts { top: 4.25rem; } }
    @keyframes entree { from { opacity: 0; transform: translateX(20px); } to { opacity: 1; transform: none; } }
  `,
})
export class Toasts {
  readonly notifications = inject(NotificationService);
  readonly icones: Record<string, string> = {
    succes: 'ri-checkbox-circle-fill',
    erreur: 'ri-error-warning-fill',
    avertissement: 'ri-alert-fill',
    info: 'ri-information-fill',
  };
}
