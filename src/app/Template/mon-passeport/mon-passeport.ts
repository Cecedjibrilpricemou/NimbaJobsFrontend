import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { NotificationService } from '../../services/notification/notification-service';
import { enregistrerFichier } from '../../services/candidature/candidature-service';
import { BlocPasseport, EtatPasseport, PasseportService } from '../../services/passeport/passeport-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { FichePasseport } from '../../shared/passeport/fiche-passeport';

/**
 * Lot 7.2 — passeport de compétences du candidat : page publique désactivée par défaut,
 * blocs choisis un par un, prénom + initiale par défaut, téléphone sur choix, QR et PDF A5.
 */
@Component({
  selector: 'app-mon-passeport',
  imports: [TPipe, Confirmation, FichePasseport],
  templateUrl: './mon-passeport.html',
  styleUrl: './mon-passeport.css',
})
export class MonPasseport implements OnInit {
  private service = inject(PasseportService);
  private notifications = inject(NotificationService);
  private sanitizer = inject(DomSanitizer);

  readonly chargement = signal(true);
  readonly etat = signal<EtatPasseport | null>(null);
  readonly enCours = signal<'actif' | 'reglages' | 'lien' | 'pdf' | null>(null);
  readonly confirmerLien = signal(false);

  // Réglages en cours de modification
  readonly blocs = signal<BlocPasseport[]>([]);
  readonly nomComplet = signal(false);
  readonly telephone = signal(false);

  readonly listeBlocs = computed(() => Object.entries(this.etat()?.blocs_disponibles ?? {}) as [BlocPasseport, string][]);
  /** QR code SVG généré par l'API, affiché comme image (aucun script exécuté) */
  readonly qr = computed<SafeUrl | null>(() => {
    const svg = this.etat()?.qr_svg;
    return svg ? this.sanitizer.bypassSecurityTrustUrl('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)) : null;
  });
  readonly modifie = computed(() => {
    const p = this.etat()?.passeport;
    return !!p && (p.nom_complet !== this.nomComplet() || p.telephone !== this.telephone()
      || [...p.blocs].sort().join() !== [...this.blocs()].sort().join());
  });

  ngOnInit(): void {
    this.service.etat().subscribe({
      next: (e) => { this.appliquer(e); this.chargement.set(false); },
      error: (err) => {
        this.chargement.set(false);
        this.notifications.erreur(messageErreurApi(err, 'Impossible de charger votre passeport.'));
      },
    });
  }

  basculerBloc(bloc: BlocPasseport): void {
    this.blocs.update((l) => (l.includes(bloc) ? l.filter((b) => b !== bloc) : [...l, bloc]));
  }

  activer(actif: boolean, caseACocher: HTMLInputElement): void {
    this.enCours.set('actif');
    this.service.modifier({ actif }).subscribe({
      next: (e) => { this.etat.set(e); this.enCours.set(null); this.notifications.succes(e.message ?? 'Passeport enregistré.'); },
      error: (err) => {
        caseACocher.checked = !actif;
        this.enCours.set(null);
        this.notifications.erreur(messageErreurApi(err, 'Le changement n\'a pas pu être enregistré.'));
      },
    });
  }

  enregistrer(): void {
    this.enCours.set('reglages');
    this.service.modifier({ blocs: this.blocs(), nom_complet: this.nomComplet(), telephone: this.telephone() }).subscribe({
      next: (e) => { this.appliquer(e); this.enCours.set(null); this.notifications.succes('Réglages enregistrés.'); },
      error: (err) => {
        this.enCours.set(null);
        this.notifications.erreur(messageErreurApi(err, 'Le changement n\'a pas pu être enregistré.'));
      },
    });
  }

  changerLien(): void {
    this.enCours.set('lien');
    this.service.nouveauLien().subscribe({
      next: (e) => {
        this.etat.set(e);
        this.enCours.set(null);
        this.confirmerLien.set(false);
        this.notifications.succes(e.message ?? 'Nouveau lien créé.');
      },
      error: (err) => {
        this.enCours.set(null);
        this.confirmerLien.set(false);
        this.notifications.erreur(messageErreurApi(err, 'Le lien n\'a pas pu être changé.'));
      },
    });
  }

  async copier(): Promise<void> {
    const url = this.etat()?.passeport.url;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      this.notifications.succes('Lien copié.');
    } catch {
      this.notifications.avertissement('Copiez le lien à la main.');
    }
  }

  telechargerPdf(): void {
    this.enCours.set('pdf');
    this.service.pdf().subscribe({
      next: (b) => { this.enCours.set(null); enregistrerFichier(b, 'passeport-de-competences.pdf'); },
      error: (err) => {
        this.enCours.set(null);
        this.notifications.erreur(messageErreurApi(err, 'Le PDF n\'a pas pu être créé.'));
      },
    });
  }

  private appliquer(e: EtatPasseport): void {
    this.etat.set(e);
    this.blocs.set([...e.passeport.blocs]);
    this.nomComplet.set(e.passeport.nom_complet);
    this.telephone.set(e.passeport.telephone);
  }
}
