import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpEventType } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { KycService } from '../../services/kyc/kyc-service';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import {
  ACTIONS_KYC, DossierKyc, FORMES_JURIDIQUES, identifiantsRequis, LIBELLES_CHAMPS, PieceKyc, STATUTS_PIECE, tailleLisible,
} from '../../models/kyc/kyc-model';
import { ETAPES_DOSSIER, etapeDuStatut, ouvrirFichier } from '../../shared/kyc/kyc-commun';
import { PAYS } from '../../shared/profil-candidat';
import { erreurPiece, pourcentageEnvoi, reduirePhoto } from '../../shared/envoi-fichier';

const TELEPHONE = /^\+?[0-9 ]{8,20}$/;
const IDENTIFIANT = /^[A-Za-z0-9][A-Za-z0-9./\- ]{3,58}$/;

import { MesDonnees } from '../../shared/mes-donnees/mes-donnees';

/**
 * KYC — "Mon dossier" (espace entreprise).
 * Avant la validation, c'est la seule page accessible : l'entreprise y
 * complète ses informations légales, dépose ses pièces (PDF, JPG ou PNG,
 * 5 Mo max) et soumet son dossier. Elle y suit ensuite l'examen : pièces
 * conformes / à remplacer, compléments demandés, décision et historique.
 *
 * Mode « lien » (/pro/completer/:jeton) : l'entreprise n'a pas encore accès à
 * son espace ; elle complète son dossier avec le lien personnel reçu par email
 * (valable 7 jours), sans se connecter.
 */
@Component({
  selector: 'app-dossier-entreprise',
  imports: [TPipe, DatePipe, ReactiveFormsModule, MesDonnees, RouterLink],
  templateUrl: './dossier-entreprise.html',
  styleUrl: '../../shared/kyc/kyc.css',
})
export class DossierEntreprise implements OnInit {
  private kyc = inject(KycService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private notifications = inject(NotificationService);
  private fb = inject(FormBuilder);
  private destroyRef = inject(DestroyRef);
  /** Jeton du lien personnel reçu par email ; absent dans l'espace connecté */
  readonly lien = inject(ActivatedRoute).snapshot.paramMap.get('jeton') ?? undefined;

  readonly ETAPES = ETAPES_DOSSIER;
  readonly FORMES = FORMES_JURIDIQUES;
  readonly PAYS = PAYS;
  readonly ACTIONS = ACTIONS_KYC;
  readonly STATUTS_PIECE = STATUTS_PIECE;
  readonly taille = tailleLisible;

  readonly dossier = signal<DossierKyc | null>(null);
  readonly chargement = signal(true);
  readonly erreurChargement = signal(false);
  /** Type de pièce en cours d'envoi */
  readonly envoi = signal<string | null>(null);
  /** Pourcentage envoyé de la pièce en cours (null : préparation de la photo) */
  readonly progression = signal<number | null>(null);
  /** Le lien personnel a expiré ou le dossier a déjà été envoyé */
  readonly lienExpire = signal<string | null>(null);
  private envoiEnCours?: Subscription;
  readonly soumission = signal(false);
  readonly edition = signal(false);
  readonly enregistrement = signal(false);
  readonly erreurInfos = signal<string | null>(null);

  readonly statut = computed(() => this.dossier()?.entreprise.statut ?? 'brouillon');
  readonly etape = computed(() => etapeDuStatut(this.statut()));
  readonly formeLibelle = computed(() => FORMES_JURIDIQUES.find((f) => f.code === this.dossier()?.entreprise.forme_juridique)?.libelle ?? '—');
  readonly piecesManquantes = computed(() =>
    (this.dossier()?.pieces ?? []).filter((p) => p.obligatoire && !p.document).map((p) => p.libelle));
  readonly champsManquants = computed(() =>
    (this.dossier()?.champs_manquants ?? []).map((c) => LIBELLES_CHAMPS[c] ?? c));
  readonly piecesARemplacer = computed(() =>
    (this.dossier()?.pieces ?? []).filter((p) => p.document?.statut === 'non_conforme').length);
  readonly pret = computed(() => !this.piecesManquantes().length && !this.champsManquants().length);

  readonly form = this.fb.nonNullable.group({
    nom_entreprise: ['', [Validators.required, Validators.maxLength(255)]],
    forme_juridique: ['', Validators.required],
    secteur_activite: ['', Validators.required],
    localisation: ['', Validators.required],
    pays: ['', Validators.required],
    adresse_siege: ['', Validators.required],
    contact: ['', [Validators.required, Validators.pattern(TELEPHONE)]],
    site_web: ['', Validators.pattern(/^https?:\/\/.+\..+/)],
    rccm: ['', Validators.pattern(IDENTIFIANT)],
    nif: ['', Validators.pattern(IDENTIFIANT)],
    numero_agrement: ['', Validators.pattern(IDENTIFIANT)],
    resp_prenom: ['', Validators.required],
    resp_nom: ['', Validators.required],
    resp_fonction: ['', Validators.required],
    resp_email: ['', [Validators.required, Validators.email]],
    resp_telephone: ['', [Validators.required, Validators.pattern(TELEPHONE)]],
    resp_representant_legal: [true],
  });
  readonly formeEditee = signal('');
  readonly requis = computed(() => identifiantsRequis(this.formeEditee()));

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.envoiEnCours?.unsubscribe());
    this.charger();
    this.form.controls.forme_juridique.valueChanges.subscribe((f) => this.formeEditee.set(f));
  }

  charger(): void {
    this.chargement.set(true);
    this.erreurChargement.set(false);
    this.kyc.monDossier(this.lien).subscribe({
      next: (d) => this.recevoir(d),
      error: (err) => {
        this.chargement.set(false);
        if (!this.verifierLien(err)) this.erreurChargement.set(true);
      },
    });
  }

  private recevoir(d: DossierKyc): void {
    this.dossier.set(d);
    this.chargement.set(false);
    // Le statut affiché dans le menu suit celui du dossier (ex. validé entre-temps)
    if (!this.lien) this.auth.majStatutEntreprise(d.entreprise.statut);
  }

  /** Lien expiré (410) : affiche l'explication à la place du dossier */
  private verifierLien(err: any): boolean {
    if (!this.lien || err?.status !== 410) return false;
    this.lienExpire.set(err?.error?.message ?? "Ce lien n'est plus valable.");
    return true;
  }

  allerAuTableauDeBord(): void {
    this.router.navigate(['/entreprisedashboard/dashboard']);
  }

  // ---------- Pièces ----------
  async deposer(piece: PieceKyc, evenement: Event): Promise<void> {
    const champ = evenement.target as HTMLInputElement;
    const original = champ.files?.[0];
    champ.value = ''; // permet de redéposer le même fichier
    if (!original) return;
    const probleme = erreurPiece(original);
    if (probleme) { this.notifications.erreur(probleme); return; }
    this.envoi.set(piece.type);
    this.progression.set(null);
    // Photo allégée dans le téléphone avant l'envoi (les PDF partent tels quels)
    const fichier = await reduirePhoto(original);
    if (this.envoi() !== piece.type) return; // annulé pendant la préparation
    this.progression.set(0);
    this.envoiEnCours = this.kyc.deposer(piece.type, fichier, this.lien).subscribe({
      next: (ev) => {
        const pourcent = pourcentageEnvoi(ev);
        if (pourcent !== null) this.progression.set(pourcent);
        if (ev.type !== HttpEventType.Response) return;
        this.finEnvoi();
        this.notifications.succes(`${piece.libelle} : pièce enregistrée.`);
        this.recharger();
      },
      error: (err) => {
        this.finEnvoi();
        if (!this.verifierLien(err)) this.notifications.erreur(this.messageErreur(err, "L'envoi a échoué. Vérifiez votre connexion et réessayez."));
      },
    });
  }

  /** Arrête l'envoi en cours (connexion trop lente, mauvais fichier…) */
  annulerEnvoi(): void {
    this.envoiEnCours?.unsubscribe();
    this.finEnvoi();
  }

  private finEnvoi(): void {
    this.envoi.set(null);
    this.progression.set(null);
    this.envoiEnCours = undefined;
  }

  retirer(piece: PieceKyc): void {
    this.envoi.set(piece.type);
    this.kyc.retirer(piece.type, this.lien).subscribe({
      next: () => { this.envoi.set(null); this.recharger(); },
      error: (err) => {
        this.envoi.set(null);
        if (!this.verifierLien(err)) this.notifications.erreur(this.messageErreur(err, 'Impossible de retirer la pièce.'));
      },
    });
  }

  voir(piece: PieceKyc): void {
    this.kyc.maPiece(piece.type, this.lien).subscribe({
      next: (f) => ouvrirFichier(f),
      error: () => this.notifications.erreur("Impossible d'ouvrir la pièce."),
    });
  }

  private recharger(): void {
    this.kyc.monDossier(this.lien).subscribe({ next: (d) => this.recevoir(d), error: (err) => this.verifierLien(err) });
  }

  // ---------- Informations ----------
  modifier(): void {
    const e = this.dossier()!.entreprise;
    this.form.reset({
      nom_entreprise: e.nom_entreprise ?? '', forme_juridique: e.forme_juridique ?? '', secteur_activite: e.secteur_activite ?? '',
      localisation: e.localisation ?? '', pays: e.pays ?? '', adresse_siege: e.adresse_siege ?? '', contact: e.contact ?? '', site_web: e.site_web ?? '',
      rccm: e.rccm ?? '', nif: e.nif ?? '', numero_agrement: e.numero_agrement ?? '', resp_prenom: e.resp_prenom ?? '',
      resp_nom: e.resp_nom ?? '', resp_fonction: e.resp_fonction ?? '', resp_email: e.resp_email ?? '',
      resp_telephone: e.resp_telephone ?? '', resp_representant_legal: e.resp_representant_legal ?? true,
    });
    this.formeEditee.set(e.forme_juridique ?? '');
    this.erreurInfos.set(null);
    this.edition.set(true);
  }

  invalide(nom: keyof typeof this.form.controls): boolean {
    const c = this.form.controls[nom];
    return c.touched && c.invalid;
  }

  enregistrer(): void {
    this.form.markAllAsTouched();
    const r = this.requis();
    const v = this.form.getRawValue();
    const manque = (r.rccm && !v.rccm.trim()) || (r.nif && !v.nif.trim()) || (r.agrement && !v.numero_agrement.trim());
    if (this.form.invalid || manque) {
      this.erreurInfos.set(manque ? 'Renseignez les identifiants légaux demandés pour cette forme juridique.' : 'Corrigez les champs en rouge.');
      return;
    }
    const vide = (s: string) => (s.trim() === '' ? null : s.trim());
    this.enregistrement.set(true);
    this.kyc.modifier({
      ...v, site_web: vide(v.site_web), rccm: vide(v.rccm),
      nif: vide(v.nif), numero_agrement: r.agrement ? vide(v.numero_agrement) : null,
    }, this.lien).subscribe({
      next: (rep) => { this.enregistrement.set(false); this.edition.set(false); this.recevoir(rep.dossier); this.notifications.succes(rep.message); },
      error: (err) => {
        this.enregistrement.set(false);
        if (!this.verifierLien(err)) this.erreurInfos.set(this.messageErreur(err, "L'enregistrement a échoué."));
      },
    });
  }

  // ---------- Soumission ----------
  soumettre(): void {
    if (!this.pret() || this.soumission()) return;
    this.soumission.set(true);
    this.kyc.soumettre(this.lien).subscribe({
      next: (rep) => { this.soumission.set(false); this.recevoir(rep.dossier); this.notifications.succes(rep.message); window.scrollTo({ top: 0, behavior: 'smooth' }); },
      error: (err) => {
        this.soumission.set(false);
        if (!this.verifierLien(err)) this.notifications.erreur(this.messageErreur(err, "L'envoi du dossier a échoué."));
      },
    });
  }

  private messageErreur(err: any, defaut: string): string {
    const erreurs = err?.error?.errors as Record<string, string[]> | undefined;
    return erreurs ? Object.values(erreurs)[0]?.[0] ?? defaut : err?.error?.message ?? defaut;
  }
}
