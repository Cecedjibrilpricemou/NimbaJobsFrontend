import { TPipe } from '../../shared/preferences/traduction';
import { Component, inject, input, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FiltresHistorique, HistoriqueService, LigneHistorique, PageHistorique, Verification } from '../../services/historique/historique-service';
import { AuthService } from '../../services/Auth/auth-service';
import { enregistrerFichier } from '../../services/candidature/candidature-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { ParametresService } from '../../services/parametres/parametres-service';

/**
 * Lot 5.1 premium — page « Historique » : qui a fait quoi dans l'espace de
 * l'entreprise. Lecture seule : aucune ligne ne peut être modifiée ni supprimée.
 * Lot 5.2 — Gratuit : 90 derniers jours ; Pass : tout l'historique et export CSV.
 * Avec [compte] (fiche entreprise du back-office) : tout l'historique et
 * « Vérifier l'intégrité » de la chaîne d'empreintes.
 */
@Component({
  selector: 'app-historique',
  imports: [TPipe, DatePipe, RouterLink],
  templateUrl: './historique.html',
  styleUrl: './historique.css',
})
export class Historique implements OnInit {
  private service = inject(HistoriqueService);
  private notifications = inject(NotificationService);
  readonly parametres = inject(ParametresService);
  readonly auth = inject(AuthService);

  /** Id du compte entreprise : mode back-office */
  readonly compte = input<number | null>(null);

  readonly exportEnCours = signal(false);
  readonly verification = signal<Verification | null>(null);
  readonly verificationEnCours = signal(false);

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
    const id = this.compte();
    (id ? this.service.admin(id, filtres) : this.service.liste(filtres)).subscribe({
      next: (d) => { this.donnees.set(d); this.chargement.set(false); },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'L’historique n’a pas pu être chargé.')); },
    });
  }

  effacer(): void {
    this.personne.set(''); this.type.set(''); this.du.set(''); this.au.set(''); this.recherche.set('');
    this.charger();
  }

  /** Export CSV des lignes filtrées (un an au plus) */
  exporter(): void {
    if (this.exportEnCours()) return;
    this.exportEnCours.set(true);
    const filtres: FiltresHistorique = { personne: this.personne(), type: this.type(), du: this.du(), au: this.au(), recherche: this.recherche().trim() };
    this.service.exporter(filtres).subscribe({
      next: (r) => {
        this.exportEnCours.set(false);
        const nom = /filename="?([^";]+)"?/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ?? 'historique.csv';
        if (r.body) enregistrerFichier(r.body, nom);
      },
      error: async (e) => {
        this.exportEnCours.set(false);
        // Réponse d'erreur reçue comme fichier : on lit le message JSON
        let corps = e?.error;
        if (corps instanceof Blob) {
          try { corps = JSON.parse(await corps.text()); } catch { corps = null; }
        }
        this.notifications.erreur(messageErreurApi({ ...e, error: corps }, 'L’export n’a pas pu être préparé.'));
      },
    });
  }

  verifier(): void {
    const id = this.compte();
    if (!id || this.verificationEnCours()) return;
    this.verificationEnCours.set(true);
    this.service.verifier(id).subscribe({
      next: (v) => { this.verificationEnCours.set(false); this.verification.set(v); },
      error: (e) => { this.verificationEnCours.set(false); this.notifications.erreur(messageErreurApi(e, 'La vérification n’a pas pu être faite.')); },
    });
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
    // Lot 8 : Bureau
    if (d['ancien_statut'] || d['nouveau_statut']) lignes.push(`${texte(d['ancien_statut']) || '—'} → ${texte(d['nouveau_statut']) || '—'}`);
    if (d['client']) lignes.push(`Client : ${texte(d['client'])}`);
    if (d['dossier']) lignes.push(`Dossier : ${texte(d['dossier'])}`);
    if (d['modele']) lignes.push(`Modèle : ${texte(d['modele'])}`);
    if (Number(d['version']) > 1) lignes.push(`Version ${texte(d['version'])}`);
    if (d['champs']) {
      const noms: Record<string, string> = { client_id: 'client', responsable_id: 'responsable', echeance: 'échéance', telephone: 'téléphone' };
      lignes.push(`Modifié : ${texte(d['champs']).split(', ').map((c) => noms[c] ?? c).join(', ')}`);
    }
    if (d['expire_le']) lignes.push(`Valable jusqu'au ${texte(d['expire_le'])}`);
    // Lot 9 : passation et absences
    if (d['repris_par']) lignes.push(`Repris par ${texte(d['repris_par'])} : ${texte(d['dossiers'] ?? 0)} dossiers, ${texte(d['taches'] ?? 0)} tâches`);
    if (d['du'] && d['au']) lignes.push(`Du ${texte(d['du'])} au ${texte(d['au'])}`);
    if (d['remplacant']) lignes.push(`Remplacé par ${texte(d['remplacant'])}`);
    return lignes;
  }
}
