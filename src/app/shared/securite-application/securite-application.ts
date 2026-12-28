import { TPipe } from '../preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ConfigurationApplication } from '../../models/user/user-model';
import { NotificationService } from '../../services/notification/notification-service';
import { EtatSecurite, SecuriteAdminService } from '../../services/securite/securite-admin-service';
import { messageErreurApi } from '../statut-candidature';

type Action =
  | { type: 'interrupteur' }
  | { type: 'codes' }
  | { type: 'reinitialiser'; id: number; email: string };

/**
 * Paramètres > Sécurité : application d'authentification des admins.
 *
 *  - interrupteur « exiger l'application » (désactivé par défaut) ; dès
 *    l'activation, chaque autre admin est prévenu par email ;
 *  - chaque changement se confirme avec le mot de passe et le code de
 *    l'application ; l'admin qui ne l'a pas encore scanne d'abord son QR code ;
 *  - codes de secours (montrés une seule fois) et remise à zéro de
 *    l'application d'un collègue qui a perdu son téléphone.
 */
@Component({
  selector: 'app-securite-application',
  imports: [TPipe],
  templateUrl: './securite-application.html',
  styleUrl: './securite-application.css',
})
export class SecuriteApplication implements OnInit {
  private service = inject(SecuriteAdminService);
  private notifications = inject(NotificationService);

  readonly etat = signal<EtatSecurite | null>(null);
  readonly erreurChargement = signal(false);

  readonly action = signal<Action | null>(null);
  readonly qr = signal<ConfigurationApplication | null>(null);
  readonly motDePasse = signal('');
  readonly code = signal('');
  readonly enCours = signal(false);
  readonly erreur = signal<string | null>(null);
  /** Codes de secours reçus : affichés une seule fois */
  readonly codesSecours = signal<string[] | null>(null);

  readonly configuree = computed(() => !!this.etat()?.moi.application_configuree);
  /** Pas encore configurée : le mot de passe affiche d'abord le QR code */
  readonly etapeQr = computed(() => !this.configuree() && !this.qr());
  readonly codeValide = computed(() => /^(\d{6}|[A-Za-z0-9]{5}[ -]?[A-Za-z0-9]{5})$/.test(this.code().trim()));

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.erreurChargement.set(false);
    this.service.etat().subscribe({
      next: (etat) => this.etat.set(etat),
      error: () => this.erreurChargement.set(true),
    });
  }

  ouvrir(action: Action): void {
    this.action.set(action);
    this.motDePasse.set('');
    this.code.set('');
    this.erreur.set(null);
    this.qr.set(null);
    this.codesSecours.set(null);
  }

  fermer(): void {
    this.action.set(null);
    this.motDePasse.set('');
    this.code.set('');
    this.erreur.set(null);
  }

  /** Étape 1 (application pas encore configurée) : QR code à scanner. */
  afficherQr(): void {
    if (!this.motDePasse() || this.enCours()) return;
    this.enCours.set(true);
    this.erreur.set(null);
    this.service.preparerMonApplication(this.motDePasse()).subscribe({
      next: (conf) => {
        this.qr.set(conf);
        this.enCours.set(false);
      },
      error: (err) => {
        this.enCours.set(false);
        this.erreur.set(messageErreurApi(err, "Le QR code n'a pas pu être affiché."));
      },
    });
  }

  confirmer(): void {
    const action = this.action();
    const etat = this.etat();
    if (!action || !etat || !this.motDePasse() || !this.codeValide() || this.enCours()) return;
    const confirmation = { mot_de_passe: this.motDePasse(), code: this.code().trim() };
    this.enCours.set(true);
    this.erreur.set(null);

    const fin = () => {
      this.enCours.set(false);
      this.action.set(null);
      this.motDePasse.set('');
      this.code.set('');
      this.qr.set(null);
      this.charger();
    };
    const echec = (err: unknown) => {
      this.enCours.set(false);
      this.code.set('');
      this.erreur.set(messageErreurApi(err, "L'opération n'a pas abouti. Réessayez."));
    };

    if (action.type === 'interrupteur') {
      const exiger = !etat.application_exigee;
      this.service.modifier(exiger, confirmation).subscribe({
        next: (r) => {
          const prevenus = r.emails_envoyes === 0 ? 'Aucun autre administrateur à prévenir.'
            : `${r.emails_envoyes} administrateur${r.emails_envoyes > 1 ? 's' : ''} prévenu${r.emails_envoyes > 1 ? 's' : ''} par email.`;
          this.notifications.succes(r.application_exigee ? `Application exigée. ${prevenus}` : `Retour au code par email. ${prevenus}`);
          if (r.codes_secours?.length) this.codesSecours.set(r.codes_secours);
          fin();
        },
        error: echec,
      });
    } else if (action.type === 'codes') {
      this.service.regenererCodesSecours(confirmation).subscribe({
        next: (r) => {
          this.notifications.succes('Nouveaux codes de secours : les anciens ne marchent plus.');
          this.codesSecours.set(r.codes_secours);
          fin();
        },
        error: echec,
      });
    } else {
      this.service.reinitialiser(action.id, confirmation).subscribe({
        next: (r) => {
          this.notifications.succes(r.email_envoye
            ? `${action.email} scannera un nouveau QR code à sa prochaine connexion (prévenu par email).`
            : `${action.email} scannera un nouveau QR code à sa prochaine connexion. L'email n'a pas pu partir.`);
          fin();
        },
        error: echec,
      });
    }
  }

  statut(a: EtatSecurite['admins'][number]): { libelle: string; fait: boolean } {
    if (a.bloque) return { libelle: 'Compte bloqué', fait: false };
    if (this.etat()?.application_exigee) {
      return a.application_configuree
        ? { libelle: 'Application configurée', fait: true }
        : { libelle: 'Scannera le QR code à sa prochaine connexion', fait: false };
    }
    return { libelle: a.application_configuree ? 'Code par email (application déjà configurée)' : 'Code par email', fait: false };
  }

  telechargerCodes(): void {
    const codes = this.codesSecours();
    if (!codes) return;
    const texte = ['Codes de secours Nimba Jobs', 'Chaque code ne sert qu’une seule fois.', '', ...codes, ''].join('\n');
    const lien = document.createElement('a');
    lien.href = URL.createObjectURL(new Blob([texte], { type: 'text/plain;charset=utf-8' }));
    lien.download = 'codes-de-secours-nimba-jobs.txt';
    lien.click();
    URL.revokeObjectURL(lien.href);
  }

  valeur(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }
}
