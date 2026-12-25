import { TPipe } from '../../shared/preferences/traduction';
import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FiltresHistorique, HistoriqueService, LigneHistorique, PageHistorique } from '../../services/historique/historique-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { ParametresService } from '../../services/parametres/parametres-service';

/**
 * Lot 5.1 premium — page « Historique » : qui a fait quoi dans l'espace de
 * l'entreprise. Lecture seule : aucune ligne ne peut être modifiée ni supprimée.
 */
@Component({
  selector: 'app-historique',
  imports: [TPipe, DatePipe],
  templateUrl: './historique.html',
  styleUrl: './historique.css',
})
export class Historique implements OnInit {
  private service = inject(HistoriqueService);
  private notifications = inject(NotificationService);
  readonly parametres = inject(ParametresService);

  readonly chargement = signal(true);
  readonly donnees = signal<PageHistorique | null>(null);

  readonly personne = signal('');
  readonly type = signal('');
  readonly du = signal('');
  readonly au = signal('');
  readonly recherche = signal('');
  readonly page = signal(1);

  ngOnInit(): void {
    this.charger();
  }

  charger(page = 1): void {
    this.page.set(page);
    this.chargement.set(true);
    const filtres: FiltresHistorique = { personne: this.personne(), type: this.type(), du: this.du(), au: this.au(), recherche: this.recherche().trim(), page };
    this.service.liste(filtres).subscribe({
      next: (d) => { this.donnees.set(d); this.chargement.set(false); },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'L’historique n’a pas pu être chargé.')); },
    });
  }

  effacer(): void {
    this.personne.set(''); this.type.set(''); this.du.set(''); this.au.set(''); this.recherche.set('');
    this.charger();
  }

  filtresActifs(): boolean {
    return !!(this.personne() || this.type() || this.du() || this.au() || this.recherche().trim());
  }

  qui(l: LigneHistorique): string {
    return l.auteur.nom || l.auteur.email || '—';
  }

  /** Détails lisibles : « avant → après », date d'entretien, rôle, permissions… */
  details(l: LigneHistorique): string[] {
    const d = (l.details ?? {}) as Record<string, unknown>;
    const texte = (v: unknown) => (Array.isArray(v) ? v.join(', ') : String(v ?? ''));
    const lignes: string[] = [];
    if (d['avant'] !== undefined || d['apres'] !== undefined) lignes.push(`${texte(d['avant']) || '—'} → ${texte(d['apres']) || '—'}`);
    if (d['date_entretien']) {
      const [jour, heure] = String(d['date_entretien']).split(' ');
      lignes.push(`Entretien le ${jour.split('-').reverse().join('/')} à ${heure}`);
    }
    if (d['role']) lignes.push(`Rôle : ${texte(d['role'])}`);
    if (d['permissions']) lignes.push(`Permissions : ${texte(d['permissions'])}`);
    if (d['ancien_titre']) lignes.push(`Ancien titre : ${texte(d['ancien_titre'])}`);
    if (d['ancien_nom']) lignes.push(`Ancien nom : ${texte(d['ancien_nom'])}`);
    if (d['motif']) lignes.push(`Motif : ${texte(d['motif'])}`);
    return lignes;
  }
}
