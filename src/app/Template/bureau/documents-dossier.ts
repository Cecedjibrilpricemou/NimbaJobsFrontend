import { Component, computed, inject, input, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { enregistrerFichier } from '../../services/candidature/candidature-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import {
  ACCEPT_DOCUMENT, BureauService, DocumentBureau, LienDepot, refusFichier, Stockage, tailleLisible,
} from '../../services/bureau/bureau-service';

/** Icône selon l'extension du fichier */
export function iconeDocument(nom: string): string {
  const ext = (nom.split('.').pop() ?? '').toLowerCase();
  if (ext === 'pdf') return 'ri-file-pdf-line';
  if (['jpg', 'jpeg', 'png'].includes(ext)) return 'ri-image-line';
  if (['doc', 'docx'].includes(ext)) return 'ri-file-word-line';
  if (['xls', 'xlsx'].includes(ext)) return 'ri-file-excel-line';
  return 'ri-file-line';
}

/**
 * Lot 8.2 : documents d'un dossier (versions, corbeille) et lien de dépôt pour le client.
 */
@Component({
  selector: 'app-documents-dossier',
  imports: [TPipe],
  template: `
    <section class="gs-carte p-3 p-md-4 mt-3" data-test="documents">
      <header class="entete">
        <h3 class="titre">{{ 'Documents' | t }}</h3>
        @if (peutAjouter()) {
          <label class="btn btn-primary btn-sm mb-0" [class.disabled]="envois().length > 0">
            <i class="ri-upload-2-line me-1" aria-hidden="true"></i>{{ 'Ajouter des fichiers' | t }}
            <input type="file" class="visually-hidden" multiple [accept]="accept" (change)="choisir($event)" data-test="choisir-fichiers">
          </label>
        }
      </header>
      <p class="aide">{{ 'Visible seulement par votre équipe. PDF, JPG, PNG, Word ou Excel, 10 Mo au plus. Un fichier du même nom devient une nouvelle version.' | t }}</p>

      @for (e of envois(); track e) { <p class="envoi" role="status"><span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>{{ 'Envoi de {n}…' | t: { n: e } }}</p> }
      @for (e of erreurs(); track $index) { <p class="text-danger small mb-1" role="alert">{{ e.nom }} : {{ e.message | t }}</p> }

      @if (chargement()) {
        <div class="text-center py-3"><span class="spinner-border spinner-border-sm text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
      } @else if (documents().length) {
        <ul class="liste">
          @for (d of documents(); track d.id) {
            <li data-test="document">
              <i [class]="icone(d.nom) + ' icone'" aria-hidden="true"></i>
              <div class="min-w-0">
                <button type="button" class="nom" (click)="telecharger(d)" [attr.aria-label]="('Télécharger' | t) + ' ' + d.nom">{{ d.nom }}</button>
                <p class="meta">
                  @if (d.version > 1) { <span>{{ 'Version {n}' | t: { n: d.version } }}</span> }
                  <span>{{ taille(d.taille) }}</span>
                  <span>{{ (d.par_client ? 'Déposé par le client' : 'Ajouté par {n}') | t: { n: d.ajoute_par ?? '' } }}</span>
                  @if (d.modifie_le) { <span>{{ date(d.modifie_le) }}</span> }
                </p>
                @if (ouvert() === d.id) {
                  <ul class="versions" data-test="versions">
                    @for (v of d.versions; track v.numero) {
                      <li><button type="button" class="btn btn-link btn-sm p-0" (click)="telecharger(d, v.numero)">{{ 'Version {n}' | t: { n: v.numero } }}</button>
                        <span>{{ taille(v.taille) }}</span><span>{{ (v.par_client ? 'Client' : v.ajoute_par) | t }}</span>
                        @if (v.ajoute_le) { <span>{{ date(v.ajoute_le) }}</span> }</li>
                    }
                  </ul>
                }
              </div>
              <div class="actions">
                @if (d.versions.length > 1) {
                  <button type="button" class="gs-btn-action" [title]="'Versions' | t" [attr.aria-label]="'Voir les versions' | t" [attr.aria-expanded]="ouvert() === d.id"
                    (click)="ouvert.set(ouvert() === d.id ? null : d.id)"><i class="ri-history-line" aria-hidden="true"></i></button>
                }
                <button type="button" class="gs-btn-action" [title]="'Télécharger' | t" [attr.aria-label]="'Télécharger' | t" (click)="telecharger(d)"><i class="ri-download-2-line" aria-hidden="true"></i></button>
                @if (auth.peutAgir('bureau_gerer')) {
                  <button type="button" class="gs-btn-action danger" [title]="'Mettre à la corbeille' | t" [attr.aria-label]="'Mettre à la corbeille' | t"
                    (click)="corbeille(d)"><i class="ri-delete-bin-line" aria-hidden="true"></i></button>
                }
              </div>
            </li>
          }
        </ul>
      } @else {
        <p class="vide">{{ 'Aucun document dans ce dossier.' | t }}</p>
      }

      @if (stockage(); as s) {
        @if (s.utilise >= 1024 * 1024) {
          <p class="stockage" [class.presque]="s.utilise > s.limite * 0.9" data-test="stockage">{{ '{n} utilisés sur {max}' | t: { n: taille(s.utilise), max: taille(s.limite) } }}</p>
        }
      }

      @if (peutAjouter()) {
        <div class="lien" data-test="lien-depot">
          <h4 class="sous-titre"><i class="ri-link me-1" aria-hidden="true"></i>{{ 'Demander des documents au client' | t }}</h4>
          @if (url(); as u) {
            <p class="mb-2 small">{{ 'Envoyez ce lien à votre client. Il pourra déposer ses fichiers sans compte, sans voir les autres documents.' | t }}</p>
            <div class="input-group">
              <input class="form-control" readonly [value]="u" [attr.aria-label]="'Lien pour le client' | t" data-test="url-depot">
              <button type="button" class="btn btn-primary" (click)="copier(u)"><i class="ri-file-copy-line me-1" aria-hidden="true"></i>{{ 'Copier' | t }}</button>
            </div>
            <p class="petit mt-2 mb-0">{{ 'Valable jusqu\\'au {d}. Il ne sera plus affiché après avoir quitté la page.' | t: { d: date(lien()!.expire_le) } }}</p>
            <button type="button" class="btn btn-link btn-sm p-0 mt-1 text-danger" (click)="desactiver()">{{ 'Désactiver le lien' | t }}</button>
          } @else if (lien(); as l) {
            <p class="mb-2 small">{{ 'Un lien est actif jusqu\\'au {d}.' | t: { d: date(l.expire_le) } }}
              @if (l.depots > 0) { {{ '{n} fichier(s) reçu(s).' | t: { n: l.depots } }} }</p>
            <div class="d-flex flex-wrap gap-2">
              <button type="button" class="btn btn-light border btn-sm" [disabled]="action()" (click)="creerLien()">{{ 'Créer un nouveau lien' | t }}</button>
              <button type="button" class="btn btn-link btn-sm text-danger" [disabled]="action()" (click)="desactiver()">{{ 'Désactiver le lien' | t }}</button>
            </div>
          } @else {
            <p class="mb-2 small">{{ 'Le client reçoit un lien valable 7 jours pour déposer ses fichiers dans ce dossier, sans créer de compte.' | t }}</p>
            <button type="button" class="btn btn-light border btn-sm" [disabled]="action()" (click)="creerLien()">{{ 'Créer un lien pour le client' | t }}</button>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .entete { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .5rem; margin-bottom: .3rem; }
    .titre { font-family: var(--nj-police-titre); font-size: 1.15rem; font-weight: 700; color: var(--nj-encre); margin: 0; }
    .aide, .petit { font-size: .85rem; color: var(--nj-encre-douce); }
    .aide { margin-bottom: .8rem; }
    .envoi { font-size: .9rem; color: var(--nj-encre); margin-bottom: .3rem; }
    .liste { list-style: none; padding: 0; margin: 0; display: grid; gap: .4rem; }
    .liste > li { display: grid; grid-template-columns: auto 1fr auto; gap: .2rem .8rem; align-items: start; border: 1px solid var(--nj-bordure);
                  border-radius: 12px; padding: .65rem .8rem; background: var(--nj-surface); }
    .icone { font-size: 1.5rem; color: var(--nj-encre-douce); line-height: 1.2; }
    .nom { background: none; border: 0; padding: 0; font-weight: 700; color: var(--nj-encre); text-align: left; overflow-wrap: anywhere; }
    .nom:hover { color: var(--nj-lien); text-decoration: underline; }
    .meta { display: flex; flex-wrap: wrap; gap: .1rem .9rem; margin: .1rem 0 0; font-size: .85rem; color: var(--nj-encre-douce); }
    .versions { list-style: none; padding: .4rem 0 0; margin: .4rem 0 0; border-top: 1px dashed var(--nj-bordure); display: grid; gap: .2rem; }
    .versions li { display: flex; flex-wrap: wrap; gap: .1rem .8rem; align-items: center; font-size: .85rem; color: var(--nj-encre-douce); }
    .actions { display: flex; gap: .2rem; }
    .vide { color: var(--nj-encre-douce); margin: 0; }
    .stockage { font-size: .85rem; color: var(--nj-encre-douce); margin: .8rem 0 0; }
    .stockage.presque { color: var(--nj-danger); font-weight: 600; }
    .lien { border-top: 1px solid var(--nj-bordure); margin-top: 1rem; padding-top: .9rem; }
    .sous-titre { font-size: 1rem; font-weight: 700; color: var(--nj-encre); margin: 0 0 .4rem; }
    .min-w-0 { min-width: 0; }
    @media (max-width: 575.98px) { .liste > li { grid-template-columns: auto 1fr; } .actions { grid-column: 1 / -1; justify-content: flex-end; } }
  `,
})
export class DocumentsDossier implements OnInit {
  private service = inject(BureauService);
  private notifications = inject(NotificationService);
  private readonly locale = inject(LOCALE_ID);
  readonly auth = inject(AuthService);

  readonly dossierId = input.required<number>();
  /** Dossier archivé : consultation seulement */
  readonly archive = input(false);

  readonly accept = ACCEPT_DOCUMENT;
  readonly chargement = signal(true);
  readonly documents = signal<DocumentBureau[]>([]);
  readonly stockage = signal<Stockage | null>(null);
  readonly lien = signal<LienDepot | null>(null);
  /** Adresse du lien, connue seulement juste après sa création */
  readonly url = signal<string | null>(null);
  readonly envois = signal<string[]>([]);
  readonly erreurs = signal<{ nom: string; message: string }[]>([]);
  readonly ouvert = signal<number | null>(null);
  readonly action = signal(false);
  readonly peutAjouter = computed(() => this.auth.peutAgir('bureau_gerer') && !this.archive());

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.service.documents(this.dossierId()).subscribe({
      next: (r) => {
        this.documents.set(r.documents);
        this.stockage.set(r.stockage);
        this.lien.set(r.lien_depot);
        this.chargement.set(false);
      },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'Impossible de charger les documents.')); },
    });
  }

  /** Envoie les fichiers choisis un par un (le serveur garde la même règle de versions) */
  choisir(evenement: Event): void {
    const champ = evenement.target as HTMLInputElement;
    const fichiers = Array.from(champ.files ?? []);
    champ.value = '';
    this.erreurs.set([]);
    const valides = fichiers.filter((f) => {
      const refus = refusFichier(f);
      if (refus) this.erreurs.update((l) => [...l, { nom: f.name, message: refus }]);
      return !refus;
    });
    this.envoyerSuivant(valides);
  }

  private envoyerSuivant(reste: File[]): void {
    const f = reste[0];
    if (!f) return;
    this.envois.set([f.name]);
    this.service.ajouterDocument(this.dossierId(), f).subscribe({
      next: (r) => {
        this.documents.update((l) => [r.document, ...l.filter((d) => d.id !== r.document.id)]);
        this.stockage.set(r.stockage);
        this.notifications.succes(r.message);
        this.envois.set([]);
        this.envoyerSuivant(reste.slice(1));
      },
      error: (e) => {
        this.envois.set([]);
        this.erreurs.update((l) => [...l, { nom: f.name, message: messageErreurApi(e, 'Le fichier n\'a pas pu être envoyé.') }]);
        // Espace plein : inutile d'envoyer les suivants
        if (e?.error?.stockage_plein) return;
        this.envoyerSuivant(reste.slice(1));
      },
    });
  }

  telecharger(d: DocumentBureau, version?: number): void {
    this.service.telechargerDocument(d.id, version).subscribe({
      next: (blob) => enregistrerFichier(blob, d.nom),
      error: () => this.notifications.erreur('Le document n\'a pas pu être téléchargé.'),
    });
  }

  corbeille(d: DocumentBureau): void {
    this.service.mettreALaCorbeille(d.id).subscribe({
      next: (r) => {
        this.documents.update((l) => l.filter((x) => x.id !== d.id));
        this.notifications.succes(r.message);
      },
      error: (e) => this.notifications.erreur(messageErreurApi(e, 'Le document n\'a pas pu être mis à la corbeille.')),
    });
  }

  creerLien(): void {
    this.action.set(true);
    this.service.creerLienDepot(this.dossierId()).subscribe({
      next: (r) => { this.action.set(false); this.lien.set(r.lien_depot); this.url.set(r.url); this.notifications.succes(r.message); },
      error: (e) => { this.action.set(false); this.notifications.erreur(messageErreurApi(e, 'Le lien n\'a pas pu être créé.')); },
    });
  }

  desactiver(): void {
    this.action.set(true);
    this.service.desactiverLienDepot(this.dossierId()).subscribe({
      next: (r) => { this.action.set(false); this.lien.set(null); this.url.set(null); this.notifications.succes(r.message); },
      error: (e) => { this.action.set(false); this.notifications.erreur(messageErreurApi(e, 'Le lien n\'a pas pu être désactivé.')); },
    });
  }

  copier(u: string): void {
    navigator.clipboard?.writeText(u).then(
      () => this.notifications.succes('Lien copié.'),
      () => this.notifications.erreur('Copiez le lien à la main.'),
    );
  }

  icone(nom: string): string {
    return iconeDocument(nom);
  }

  taille(octets: number): string {
    return tailleLisible(octets);
  }

  date(d: string): string {
    return formatDate(d, 'd MMM y', this.locale);
  }
}
