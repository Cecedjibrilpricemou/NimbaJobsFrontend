import { TPipe } from '../../shared/preferences/traduction';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthLayout } from '../../shared/auth-layout/auth-layout';
import { Invitation, MembreService } from '../../services/membre/membre-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';

/**
 * Lot 4.1 premium — lien d'invitation reçu par email (valable 7 jours) :
 * la personne invitée choisit son mot de passe (ou accepte simplement si son
 * compte existe déjà), puis se connecte à l'espace pro avec le code email.
 */
@Component({
  selector: 'app-invitation',
  imports: [TPipe, DatePipe, RouterLink, AuthLayout],
  templateUrl: './invitation.html',
})
export class InvitationPage implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private service = inject(MembreService);
  private notifications = inject(NotificationService);

  readonly chargement = signal(true);
  readonly invitation = signal<Invitation | null>(null);
  readonly invalide = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly essaye = signal(false);

  readonly motDePasse = signal('');
  readonly confirmation = signal('');
  readonly cgu = signal(false);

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
    this.service.invitation(this.jeton).subscribe({
      next: (i) => { this.invitation.set(i); this.chargement.set(false); },
      error: () => { this.invalide.set(true); this.chargement.set(false); },
    });
  }

  erreurMotDePasse(): string {
    if (this.motDePasse().length < 8) return '8 caractères minimum.';
    if (this.motDePasse() !== this.confirmation()) return 'Les deux mots de passe sont différents.';
    return '';
  }

  accepter(): void {
    const inv = this.invitation();
    if (!inv || this.envoi()) return;
    this.essaye.set(true);
    if (!inv.compte_existant && (this.erreurMotDePasse() || !this.cgu())) return;
    this.envoi.set(true);
    this.erreur.set('');
    const donnees = inv.compte_existant ? {} : { password: this.motDePasse(), password_confirmation: this.confirmation(), cgu: true };
    this.service.accepter(this.jeton, donnees).subscribe({
      next: (r) => {
        this.notifications.succes(r.message);
        this.router.navigate(['/pro/connexion'], { queryParams: { email: r.email } });
      },
      error: (e) => {
        this.envoi.set(false);
        if (e?.status === 410) { this.invalide.set(true); return; }
        this.erreur.set(messageErreurApi(e, 'L’invitation n’a pas pu être acceptée.'));
      },
    });
  }
}
