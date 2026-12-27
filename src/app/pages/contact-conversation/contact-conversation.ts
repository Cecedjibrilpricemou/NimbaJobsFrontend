import { Component, DestroyRef, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthLayout } from '../../shared/auth-layout/auth-layout';
import { messageErreurApi } from '../../shared/statut-candidature';
import { Messagesservice } from '../../services/message/messagesservice';
import { ConversationPublique } from '../../models/message-model/message-model';

/**
 * Lien reçu dans la réponse de l'équipe (30 jours, sans compte) : la
 * personne relit la conversation et répond sur le site.
 */
@Component({
  selector: 'app-contact-conversation',
  imports: [TPipe, AuthLayout, FormsModule, RouterLink],
  template: `
    <app-auth-layout accroche="Continuez la conversation avec notre équipe, sans créer de compte.">
      @if (chargement()) {
        <div class="text-center py-5"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
      } @else if (invalide()) {
        <h2 class="auth-titre">{{ 'Lien plus valable' | t }}</h2>
        <div class="auth-alerte erreur" role="alert"><i class="ri-error-warning-line" aria-hidden="true"></i>
          <span>{{ 'Ce lien a expiré ou a été remplacé par un plus récent. Utilisez le dernier email reçu, ou écrivez-nous depuis l\\'accueil.' | t }}</span></div>
        <a routerLink="/" fragment="contact" class="auth-bouton d-block text-center text-decoration-none mt-3">{{ 'Écrire un nouveau message' | t }}</a>
      } @else if (conversation(); as c) {
        <h2 class="auth-titre">{{ c.sujet }}</h2>
        @if (c.expire_le) { <p class="auth-sous-titre">{{ 'Vous pouvez répondre jusqu\\'au {d}.' | t: { d: date(c.expire_le) } }}</p> }

        <ol class="fil list-unstyled">
          <li class="bulle moi"><div class="auteur">{{ 'Vous' | t }} <span>{{ date(c.created_at, true) }}</span></div><p>{{ c.message }}</p></li>
          @for (r of c.reponses; track $index) {
            <li class="bulle" [class.moi]="r.auteur === 'visiteur'" [class.equipe]="r.auteur === 'equipe'">
              <div class="auteur">{{ (r.auteur === 'equipe' ? 'Notre équipe' : 'Vous') | t }} <span>{{ date(r.created_at, true) }}</span></div>
              <p>{{ r.contenu }}</p>
            </li>
          }
        </ol>

        @if (envoye()) {
          <div class="auth-alerte succes" role="status"><i class="ri-checkbox-circle-line" aria-hidden="true"></i>
            <span>{{ 'Réponse envoyée. Nous vous répondrons par email.' | t }}</span></div>
        }
        <form (ngSubmit)="envoyer()">
          <label for="reponse-visiteur" class="form-label fw-semibold mt-2">{{ 'Votre réponse' | t }}</label>
          <textarea id="reponse-visiteur" name="contenu" class="form-control" rows="4" maxlength="2000"
            [ngModel]="contenu()" (ngModelChange)="contenu.set($event)"></textarea>
          @if (erreur()) { <div class="auth-alerte erreur mt-2" role="alert"><i class="ri-error-warning-line" aria-hidden="true"></i><span>{{ erreur()! | t }}</span></div> }
          <button type="submit" class="auth-bouton w-100 mt-3" [disabled]="!contenu().trim() || envoi()">
            @if (envoi()) { <span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>{{ 'Envoi…' | t }} }
            @else { <i class="ri-send-plane-fill me-1" aria-hidden="true"></i>{{ 'Envoyer ma réponse' | t }} }
          </button>
        </form>
      }
    </app-auth-layout>
  `,
  styles: `
    .fil { display: grid; gap: .65rem; margin: 1rem 0; }
    .bulle { max-width: 92%; padding: .7rem .9rem; border-radius: 14px; border: 1px solid var(--nj-bordure); }
    .bulle.moi { justify-self: end; background: var(--nj-fond); border-bottom-right-radius: 4px; }
    .bulle.equipe { justify-self: start; background: var(--nj-info-fond); border-color: transparent; border-bottom-left-radius: 4px; }
    .auteur { font-size: .85rem; font-weight: 700; color: var(--nj-encre); margin-bottom: .2rem; }
    .auteur span { font-weight: 400; color: var(--nj-encre-douce); margin-left: .35rem; }
    .bulle p { margin: 0; white-space: pre-line; color: var(--nj-encre); overflow-wrap: anywhere; }
  `,
})
export class ContactConversationPage implements OnInit {
  private route = inject(ActivatedRoute);
  private service = inject(Messagesservice);
  private readonly locale = inject(LOCALE_ID);

  readonly chargement = signal(true);
  readonly invalide = signal(false);
  readonly conversation = signal<ConversationPublique | null>(null);
  readonly contenu = signal('');
  readonly envoi = signal(false);
  readonly envoye = signal(false);
  readonly erreur = signal<string | null>(null);
  private jeton = '';

  constructor() {
    // Le lien est personnel : ni indexé ni transmis à d'autres sites
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    meta.updateTag({ name: 'referrer', content: 'no-referrer' });
    inject(DestroyRef).onDestroy(() => {
      meta.updateTag({ name: 'robots', content: 'index, follow' });
      meta.removeTag("name='referrer'");
    });
  }

  ngOnInit(): void {
    this.jeton = this.route.snapshot.paramMap.get('jeton') ?? '';
    if (!/^[A-Za-z0-9]{40}$/.test(this.jeton)) { this.invalide.set(true); this.chargement.set(false); return; }
    this.service.conversation(this.jeton).subscribe({
      next: (c) => { this.conversation.set(c); this.chargement.set(false); },
      error: () => { this.invalide.set(true); this.chargement.set(false); },
    });
  }

  envoyer(): void {
    const contenu = this.contenu().trim();
    if (!contenu || this.envoi()) return;
    this.envoi.set(true);
    this.erreur.set(null);
    this.envoye.set(false);
    this.service.repondreVisiteur(this.jeton, contenu).subscribe({
      next: (c) => { this.conversation.set(c); this.contenu.set(''); this.envoi.set(false); this.envoye.set(true); },
      error: (e) => {
        this.envoi.set(false);
        if (e?.status === 404) { this.invalide.set(true); return; }
        this.erreur.set(messageErreurApi(e, "La réponse n'a pas pu être envoyée."));
      },
    });
  }

  date(d: string, heure = false): string {
    return formatDate(d, heure ? 'd MMM y, HH:mm' : 'd MMMM y', this.locale);
  }
}
