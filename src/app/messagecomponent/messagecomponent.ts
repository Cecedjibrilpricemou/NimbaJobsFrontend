import { TPipe } from '../shared/preferences/traduction';
import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Messagesservice } from '../services/message/messagesservice';
import { MessageDetail, MessageModel, PageMessages, PROFILS_CONTACT, StatutMessage } from '../models/message-model/message-model';
import { NotificationService } from '../services/notification/notification-service';
import { messageErreurApi } from '../shared/statut-candidature';

type Filtre = 'actifs' | StatutMessage;

const STATUTS: Record<StatutMessage, { libelle: string; badge: string }> = {
  nouveau: { libelle: 'Nouveau', badge: 'badge-attente' },
  lu: { libelle: 'Lu', badge: 'badge-vue' },
  repondu: { libelle: 'Répondu', badge: 'badge-acceptee' },
  archive: { libelle: 'Archivé', badge: 'badge-neutre' },
};

/**
 * Messagerie de contact (admin) : messages de l'accueil par statut, lecture
 * de la conversation, réponse envoyée par email avec un lien pour que la
 * personne réponde sur le site, archivage et suppression définitive.
 */
@Component({
  selector: 'app-messagecomponent',
  imports: [TPipe, DatePipe, FormsModule],
  templateUrl: './messagecomponent.html',
  styleUrl: './messagecomponent.css',
})
export class Messagecomponent implements OnInit, OnDestroy {
  private messageService = inject(Messagesservice);
  private notifications = inject(NotificationService);

  readonly filtres: { valeur: Filtre; libelle: string }[] = [
    { valeur: 'actifs', libelle: 'À traiter et répondus' },
    { valeur: 'nouveau', libelle: 'Nouveaux' },
    { valeur: 'repondu', libelle: 'Répondus' },
    { valeur: 'archive', libelle: 'Archivés' },
  ];

  readonly page = signal<PageMessages | null>(null);
  readonly chargement = signal(true);
  readonly erreur = signal(false);
  readonly filtre = signal<Filtre>('actifs');
  readonly recherche = signal('');
  readonly numeroPage = signal(1);

  readonly ouvert = signal<MessageDetail | null>(null);
  readonly chargementDetail = signal(false);
  readonly reponse = signal('');
  readonly envoi = signal(false);
  readonly confirmerSuppression = signal(false);

  readonly messages = computed(() => this.page()?.data ?? []);
  readonly compteurs = computed(() => this.page()?.compteurs ?? null);

  private minuterie: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.charger();
  }

  ngOnDestroy(): void {
    if (this.minuterie) clearTimeout(this.minuterie);
  }

  compte(f: Filtre): number | null {
    const c = this.compteurs();
    if (!c) return null;
    return f === 'actifs' ? c.nouveau + c.lu + c.repondu : c[f];
  }

  statut(s: StatutMessage) { return STATUTS[s]; }

  profil(p: string | null): string | null {
    return PROFILS_CONTACT.find((x) => x.valeur === p)?.libelle ?? null;
  }

  choisirFiltre(f: Filtre): void {
    this.filtre.set(f);
    this.numeroPage.set(1);
    this.charger();
  }

  rechercher(terme: string): void {
    this.recherche.set(terme);
    if (this.minuterie) clearTimeout(this.minuterie);
    this.minuterie = setTimeout(() => { this.numeroPage.set(1); this.charger(); }, 300);
  }

  allerPage(n: number): void {
    this.numeroPage.set(n);
    this.charger();
  }

  charger(): void {
    this.chargement.set(true);
    this.erreur.set(false);
    this.messageService.liste({ statut: this.filtre(), q: this.recherche(), page: this.numeroPage() }).subscribe({
      next: (p) => { this.page.set(p); this.chargement.set(false); },
      error: () => { this.erreur.set(true); this.chargement.set(false); },
    });
    this.messageService.chargerNonLus();
  }

  ouvrir(m: MessageModel): void {
    this.reponse.set('');
    this.confirmerSuppression.set(false);
    this.chargementDetail.set(true);
    this.ouvert.set({ ...m, reponses: [], lien_actif: false });
    this.messageService.detail(m.id).subscribe({
      next: (r) => { this.ouvert.set(r.data); this.chargementDetail.set(false); this.remplacer(r.data); },
      error: (err) => { this.chargementDetail.set(false); this.notifications.erreur(messageErreurApi(err, "Le message n'a pas pu être ouvert.")); },
    });
  }

  fermer(): void {
    this.ouvert.set(null);
  }

  envoyerReponse(): void {
    const m = this.ouvert();
    const contenu = this.reponse().trim();
    if (!m || !contenu || this.envoi()) return;
    this.envoi.set(true);
    this.messageService.repondre(m.id, contenu).subscribe({
      next: (r) => {
        this.envoi.set(false);
        this.reponse.set('');
        this.ouvert.set(r.data);
        this.remplacer(r.data);
        r.email_envoye ? this.notifications.succes(r.message) : this.notifications.avertissement(r.message);
      },
      error: (err) => { this.envoi.set(false); this.notifications.erreur(messageErreurApi(err, "La réponse n'a pas pu être envoyée.")); },
    });
  }

  changerStatut(statut: StatutMessage): void {
    const m = this.ouvert();
    if (!m) return;
    this.messageService.changerStatut(m.id, statut).subscribe({
      next: (r) => {
        this.notifications.succes(statut === 'archive' ? 'Message archivé.' : statut === 'nouveau' ? 'Message marqué comme non lu.' : 'Statut mis à jour.');
        if (statut === 'archive' || statut === 'nouveau') { this.fermer(); this.charger(); return; }
        this.ouvert.set(r.data);
        this.remplacer(r.data);
      },
      error: (err) => this.notifications.erreur(messageErreurApi(err, "Le statut n'a pas pu être changé.")),
    });
  }

  supprimer(): void {
    const m = this.ouvert();
    if (!m) return;
    this.messageService.supprimer(m.id).subscribe({
      next: (r) => { this.notifications.succes(r.message); this.fermer(); this.charger(); },
      error: (err) => this.notifications.erreur(messageErreurApi(err, "Le message n'a pas pu être supprimé.")),
    });
  }

  /** Met à jour la ligne de la liste sans tout recharger */
  private remplacer(d: MessageDetail): void {
    const p = this.page();
    if (!p) return;
    this.page.set({ ...p, data: p.data.map((m) => (m.id === d.id ? { ...m, statut: d.statut, reponses_count: d.reponses.length } : m)) });
  }
}
