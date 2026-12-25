import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ListeMembres, MembreService, RoleMembre } from '../../services/membre/membre-service';
import { NotificationService } from '../../services/notification/notification-service';
import { AuthService } from '../../services/Auth/auth-service';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { messageErreurApi } from '../../shared/statut-candidature';

/**
 * Lot 4.2 premium — section « Rôles » de la page Membres : rôles prêts à
 * l'emploi (non modifiables) et rôles créés par l'entreprise (cases à cocher).
 * Un membre ne donne pas plus de droits que les siens ; « abonnement » est
 * réservé au propriétaire (l'API vérifie aussi).
 */
@Component({
  selector: 'app-roles-entreprise',
  imports: [TPipe, Confirmation, NgTemplateOutlet],
  templateUrl: './roles-entreprise.html',
  styleUrl: './membres.css',
})
export class RolesEntreprise {
  private service = inject(MembreService);
  private notifications = inject(NotificationService);
  private auth = inject(AuthService);

  readonly donnees = input.required<ListeMembres>();
  readonly maj = output<ListeMembres>();

  /** null : formulaire fermé ; 0 : nouveau rôle ; sinon id du rôle modifié */
  readonly edition = signal<number | null>(null);
  readonly nom = signal('');
  readonly cochees = signal<string[]>([]);
  readonly envoi = signal(false);
  readonly aSupprimer = signal<RoleMembre | null>(null);

  readonly personnalises = computed(() => this.donnees().roles.filter((r) => r.personnalise));
  readonly maximumAtteint = computed(() => this.personnalises().length >= this.donnees().max_roles);
  readonly formulaireValide = computed(() => this.nom().trim().length >= 2 && this.cochees().length > 0);

  libellePermission(cle: string): string {
    return this.donnees().permissions.find((p) => p.valeur === cle)?.libelle ?? cle;
  }

  /** Permission que la personne connectée peut donner */
  peutCocher(cle: string): boolean {
    const d = this.auth.droits();
    if (!d || d.proprietaire) return true;
    return cle !== 'abonnement' && d.permissions.includes(cle as never);
  }

  /** Rôle que la personne connectée peut modifier ou supprimer */
  peutGerer(r: RoleMembre): boolean {
    return r.permissions.every((p) => this.peutCocher(p));
  }

  ouvrir(r?: RoleMembre): void {
    this.edition.set(r?.id ?? 0);
    this.nom.set(r?.libelle ?? '');
    this.cochees.set(r ? [...r.permissions] : []);
  }

  basculer(cle: string, coche: boolean): void {
    let liste = this.cochees().filter((p) => p !== cle);
    if (coche) liste.push(cle);
    // « Décider » entraîne « Voir les candidatures »
    if (liste.includes('decider') && !liste.includes('candidatures')) liste.push('candidatures');
    // Lot 8.1 : « Bureau : gérer » entraîne « Bureau : voir »
    if (liste.includes('bureau_gerer') && !liste.includes('bureau')) liste.push('bureau');
    this.cochees.set(liste);
  }

  /** « Voir les candidatures » reste cochée tant que « Décider » l'est (de même pour le Bureau) */
  verrouillee(cle: string): boolean {
    return (cle === 'candidatures' && this.cochees().includes('decider'))
      || (cle === 'bureau' && this.cochees().includes('bureau_gerer'));
  }

  enregistrer(): void {
    if (!this.formulaireValide() || this.envoi()) return;
    const id = this.edition();
    const ordre = this.donnees().permissions.map((p) => p.valeur).filter((p) => this.cochees().includes(p));
    const requete = id ? this.service.modifierRole(id, this.nom().trim(), ordre) : this.service.creerRole(this.nom().trim(), ordre);
    this.envoi.set(true);
    requete.subscribe({
      next: (r) => { this.envoi.set(false); this.edition.set(null); this.maj.emit(r); this.notifications.succes(r.message); },
      error: (e) => { this.envoi.set(false); this.notifications.erreur(messageErreurApi(e, 'Le rôle n’a pas pu être enregistré.')); },
    });
  }

  supprimer(): void {
    const r = this.aSupprimer();
    if (!r?.id) return;
    this.envoi.set(true);
    this.service.supprimerRole(r.id).subscribe({
      next: (res) => { this.envoi.set(false); this.aSupprimer.set(null); this.maj.emit(res); this.notifications.succes(res.message); },
      error: (e) => { this.envoi.set(false); this.aSupprimer.set(null); this.notifications.erreur(messageErreurApi(e, 'Le rôle n’a pas pu être supprimé.')); },
    });
  }
}
