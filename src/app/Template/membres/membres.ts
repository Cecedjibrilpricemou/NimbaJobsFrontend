import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ListeMembres, Membre, MembreService, Passation, RoleMembre } from '../../services/membre/membre-service';
import { RolesEntreprise } from './roles-entreprise';
import { NotificationService } from '../../services/notification/notification-service';
import { AuthService } from '../../services/Auth/auth-service';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { messageErreurApi } from '../../shared/statut-candidature';

const STATUTS: Record<string, { libelle: string; badge: string }> = {
  actif: { libelle: 'Actif', badge: 'badge-statut badge-acceptee' },
  invite: { libelle: 'Invitation envoyée', badge: 'badge-statut badge-attente' },
  invitation_expiree: { libelle: 'Invitation expirée', badge: 'badge-statut badge-refusee' },
  retire: { libelle: 'Retiré', badge: 'badge-statut badge-entretien' },
};

/**
 * Lot 4.1 premium — page entreprise « Membres » : inviter des collègues par
 * email avec un rôle, changer leur rôle, les retirer (accès coupé tout de suite),
 * choisir qui garde ses droits quand la formule ne suffit plus.
 */
@Component({
  selector: 'app-membres',
  imports: [TPipe, DatePipe, RouterLink, Confirmation, RolesEntreprise],
  templateUrl: './membres.html',
  styleUrl: './membres.css',
})
export class Membres implements OnInit {
  private service = inject(MembreService);
  private notifications = inject(NotificationService);
  readonly auth = inject(AuthService);

  readonly STATUTS = STATUTS;
  readonly chargement = signal(true);
  readonly donnees = signal<ListeMembres | null>(null);
  readonly envoi = signal(false);
  readonly enCours = signal<number | null>(null);
  readonly aRetirer = signal<Membre | null>(null);
  /** Lot 9 : passation des dossiers en cours et des tâches à faire avant le retrait */
  readonly passation = signal<Passation | null>(null);
  readonly chargementPassation = signal(false);
  readonly reprendrePar = signal<number | null>(null);
  readonly erreurPassation = signal<string | null>(null);
  readonly aReprendre = computed(() => { const p = this.passation()?.a_reprendre; return p ? p.dossiers + p.taches : 0; });
  readonly afficherRetires = signal(false);

  readonly email = signal('');
  readonly prenom = signal('');
  readonly nom = signal('');
  readonly role = signal('recruteur');
  /** Rôle envoyé : le choix, ou à défaut le premier rôle que la personne connectée peut donner */
  readonly roleInvitation = computed(() => {
    const roles = this.donnees()?.roles ?? [];
    return (roles.find((r) => r.valeur === this.role() && this.peutDonner(r)) ?? roles.find((r) => this.peutDonner(r)))?.valeur ?? '';
  });

  readonly placesPleines = computed(() => !!this.donnees() && this.donnees()!.places_utilisees >= this.donnees()!.limite);
  readonly visibles = computed(() => (this.donnees()?.membres ?? []).filter((m) => this.afficherRetires() || m.statut !== 'retire'));
  readonly nombreRetires = computed(() => (this.donnees()?.membres ?? []).filter((m) => m.statut === 'retire').length);
  readonly formulaireValide = computed(() => /^\S+@\S+\.\S+$/.test(this.email().trim()) && !!this.prenom().trim() && !!this.nom().trim() && !!this.roleInvitation());

  ngOnInit(): void {
    this.service.liste().subscribe({
      next: (d) => { this.donnees.set(d); this.chargement.set(false); },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'Les membres n’ont pas pu être chargés.')); },
    });
  }

  /** Lot 4.2 : on ne donne pas plus de droits que les siens ; « abonnement » : propriétaire seulement */
  peutDonner(r: RoleMembre): boolean {
    const d = this.auth.droits();
    if (!d || d.proprietaire) return true;
    return r.permissions.every((p) => p !== 'abonnement' && d.permissions.includes(p as never));
  }

  /** Le compte connecté (on ne peut ni changer son propre rôle, ni se retirer) */
  estMoi(m: Membre): boolean {
    return m.email === this.auth.session()?.email;
  }

  inviter(): void {
    if (!this.formulaireValide() || this.envoi()) return;
    this.envoi.set(true);
    this.service.inviter({ email: this.email().trim(), prenom: this.prenom().trim(), nom: this.nom().trim(), role: this.roleInvitation() }).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.donnees.set(r);
        this.notifications.succes(r.message);
        this.email.set(''); this.prenom.set(''); this.nom.set('');
      },
      error: (e) => { this.envoi.set(false); this.notifications.erreur(messageErreurApi(e, 'L’invitation n’a pas pu être envoyée.')); },
    });
  }

  changerRole(m: Membre, role: string): void {
    if (role === m.role) return;
    this.executer(m.id, this.service.changerRole(m.id, role));
  }

  renvoyer(m: Membre): void {
    this.executer(m.id, this.service.renvoyer(m.id));
  }

  basculerLecture(m: Membre): void {
    this.executer(m.id, this.service.lectureSeule(m.id, !m.lecture_seule));
  }

  demanderRetrait(m: Membre): void {
    this.aRetirer.set(m);
    this.passation.set(null);
    this.reprendrePar.set(null);
    this.erreurPassation.set(null);
    if (m.statut === 'actif') this.chargerPassation(m.id);
  }

  private chargerPassation(id: number): void {
    this.chargementPassation.set(true);
    this.service.passation(id).subscribe({
      next: (p) => { this.chargementPassation.set(false); this.passation.set(p); },
      error: () => this.chargementPassation.set(false),
    });
  }

  fermerRetrait(): void {
    this.aRetirer.set(null);
    this.passation.set(null);
  }

  retirer(): void {
    const m = this.aRetirer();
    if (!m || this.chargementPassation()) return;
    if (this.aReprendre() > 0 && !this.reprendrePar()) {
      this.erreurPassation.set('Choisissez qui reprend ses dossiers et ses tâches.');
      return;
    }
    this.enCours.set(m.id);
    this.service.retirer(m.id, this.reprendrePar()).subscribe({
      next: (r) => { this.enCours.set(null); this.donnees.set(r); this.notifications.succes(r.message); this.fermerRetrait(); },
      error: (e) => {
        this.enCours.set(null);
        // Du travail lui a été confié entre-temps : on recharge et on demande qui reprend
        if (e?.error?.code === 'passation_requise') { this.erreurPassation.set(messageErreurApi(e, '')); this.chargerPassation(m.id); return; }
        this.notifications.erreur(messageErreurApi(e, 'L’action n’a pas pu être enregistrée.'));
        this.fermerRetrait();
      },
    });
  }

  messageRetrait(): string {
    const m = this.aRetirer();
    if (!m) return '';
    return m.statut === 'actif'
      ? `${m.prenom} ${m.nom} n'aura plus accès à votre espace, tout de suite. Son compte et ce qu'il a fait restent enregistrés ; vous pourrez l'inviter à nouveau.`
      : `L'invitation envoyée à ${m.email} ne sera plus valable.`;
  }

  private executer(id: number, requete: ReturnType<MembreService['retirer']>, apres?: () => void): void {
    this.enCours.set(id);
    requete.subscribe({
      next: (r) => { this.enCours.set(null); this.donnees.set(r); this.notifications.succes(r.message); apres?.(); },
      error: (e) => { this.enCours.set(null); this.notifications.erreur(messageErreurApi(e, 'L’action n’a pas pu être enregistrée.')); apres?.(); },
    });
  }
}
