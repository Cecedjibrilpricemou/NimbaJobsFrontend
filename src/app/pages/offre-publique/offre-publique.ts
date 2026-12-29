import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, inject, OnInit, PLATFORM_ID, signal } from '@angular/core';
import { DatePipe, isPlatformBrowser } from '@angular/common';
import { CvthequeService } from '../../services/cvtheque/cvtheque-service';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { OffreService } from '../../services/offre/offre-service';
import { AuthService } from '../../services/Auth/auth-service';
import { ParametresService } from '../../services/parametres/parametres-service';
import { NotificationService } from '../../services/notification/notification-service';
import { OffreModel } from '../../models/offre/offre-model';
import { infoStatutOffre } from '../../shared/statut-offre';
import { infoExperience, infoTypeOffre, libellesCouverture, infoCategorie } from '../../shared/type-offre';
import { EntetePublique } from '../../shared/entete-publique/entete-publique';
import { infoMode, lieuOffre, LieuOffrePipe, RemunerationPipe } from '../../shared/lieu-offre';
import { MOTIFS_SIGNALEMENT, MotifSignalement, REGLE_OR, REGLE_OR_PETIT_BOULOT } from '../../shared/signalement';
import { SignalementService } from '../../services/signalement/signalement-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { ReactiviteEntreprise } from '../../shared/reactivite/reactivite';
import { Seo } from '../../shared/seo';
import { jobPosting } from '../../shared/donnees-structurees';
import { domaineLien, lienExterne, postuleAilleurs } from '../../shared/lien-candidature';
import { CandidatureService } from '../../services/candidature/candidature-service';
import { CandidatureModel } from '../../models/candidature/candidature-model';
import { OffresExternesService } from '../../services/offres-externes/offres-externes-service';

/** Jour où l'invitation à créer un compte a été montrée (une fois par jour au plus) */
const CLE_INVITATION = 'nj_invitation_compte';

/**
 * Priorité 2 — page PUBLIQUE d'une offre : /offres/:id
 *
 * C'est le lien que l'on partage (WhatsApp, LinkedIn, Facebook) : il doit
 * s'ouvrir sans compte, présenter toute l'offre et mener à "Postuler".
 * (Avant, une offre n'avait pas d'adresse propre : impossible de la partager.)
 *
 * La même page sert dans l'espace candidat (/dashboardetudiant/offres/:id, route
 * avec data.espace = 'etudiant') : sans l'entête public, avec « Retour aux offres »,
 * et le formulaire de candidature reste lui aussi dans l'espace.
 */
@Component({
  selector: 'app-offre-publique',
  imports: [TPipe, RouterLink, DatePipe, EntetePublique, LieuOffrePipe, RemunerationPipe, ReactiviteEntreprise],
  templateUrl: './offre-publique.html',
  styleUrl: './offre-publique.css',
  // Point 2 : rendue par le serveur pour les robots, redessinée dans le navigateur (session)
  host: { ngSkipHydration: 'true' },
})
export class OffrePublique implements OnInit {
  readonly infoMode = infoMode;
  private route = inject(ActivatedRoute);
  private candidatureService = inject(CandidatureService);
  /** Page ouverte depuis l'espace candidat (menu de l'espace autour) */
  readonly dansEspace = this.route.snapshot.data['espace'] === 'etudiant';
  /** Liste des offres : celle de l'espace, ou la section « offres » de l'accueil */
  readonly lienListe = this.dansEspace ? ['/dashboardetudiant/offres'] : ['/offres'];
  readonly fragmentListe: string | undefined = undefined;
  private offreService = inject(OffreService);
  /** Lot 11.1 : vue comptée depuis le navigateur seulement (pas pendant le rendu serveur) */
  private cvtheque = inject(CvthequeService);
  private navigateur = isPlatformBrowser(inject(PLATFORM_ID));
  private seo = inject(Seo);
  private notifications = inject(NotificationService);
  readonly auth = inject(AuthService);
  readonly parametres = inject(ParametresService);

  readonly offre = signal<OffreModel | null>(null);
  readonly chargement = signal(true);
  readonly introuvable = signal(false);

  readonly statut = computed(() => infoStatutOffre(this.offre()?.statut ?? ''));
  readonly type = computed(() => infoTypeOffre(this.offre()?.type));
  readonly experience = computed(() => infoExperience(this.offre()?.experience));
  /** Lot 3 : bourse d'études et ce qu'elle couvre */
  readonly bourse = computed(() => this.offre()?.type === 'bourse');
  /** Lot A3.2 : petit boulot (catégorie, horaires, personnes recherchées) */
  readonly petitBoulot = computed(() => this.offre()?.type === 'petit_boulot');
  readonly categorie = computed(() => infoCategorie(this.offre()?.categorie));
  readonly couverture = computed(() => libellesCouverture(this.offre()?.couverture));
  /** Lot 2 premium : fermée si l'offre est expirée ou si les candidatures sont closes (date limite, clôture) */
  readonly ouverte = computed(() => !!this.offre() && this.offre()!.statut !== 'expire' && !this.offre()!.candidatures_closes);
  readonly expiree = computed(() => this.offre()?.statut === 'expire');
  /** Seuls les candidats (ou visiteurs) postulent ; une entreprise ou l'admin consulte. */
  readonly peutPostuler = computed(() => !['entreprise', 'admin'].includes(this.auth.session()?.role ?? ''));
  /** Lot 2 : offre qui se postule sur le site de l'organisme (lien externe en https) */
  readonly ailleurs = computed(() => postuleAilleurs(this.offre()));
  readonly lienCandidature = computed(() => lienExterne(this.offre()?.lien_candidature));
  readonly domaine = computed(() => domaineLien(this.offre()?.lien_candidature));
  readonly lienPostuler = computed(() =>
    this.dansEspace ? ['/dashboardetudiant/offres', this.offre()?.id, 'postuler'] : ['/offre', this.offre()?.id, 'postuler']
  );
  /** Candidature déjà envoyée par le candidat connecté pour cette offre */
  readonly maCandidature = signal<CandidatureModel | null>(null);

  /* ---------- Offre sur le site de l'organisme : inviter à créer un compte, suivi « J'ai postulé » ---------- */
  private externes = inject(OffresExternesService);
  readonly estCandidat = computed(() => this.auth.session()?.role === 'etudiant');
  /** Inscription depuis cette offre : retour sur l'offre, et origine comptée (statistiques admin) */
  readonly paramsInscription = computed(() => ({ returnUrl: `/offres/${this.offre()?.id ?? ''}`, origine: this.offre()?.id ?? '' }));
  readonly fenetreCompte = signal(false);
  readonly aClique = signal(false);
  /** Le candidat a indiqué avoir postulé sur le site de l'organisme */
  readonly declaree = signal(false);
  readonly declarationEnCours = signal(false);

  /** Clic vers le site : compté ; un visiteur sans compte voit d'abord l'invitation (une fois par jour) */
  clicSite(event: MouseEvent): void {
    const id = this.offre()?.id;
    if (!id) return;
    this.externes.signalerClic(id).subscribe({ error: () => undefined });
    this.aClique.set(true);
    if (!this.auth.estConnecte() && this.inviterAujourdhui()) {
      event.preventDefault();
      this.fenetreCompte.set(true);
    }
  }

  continuerVersSite(): void {
    const lien = this.lienCandidature();
    this.fenetreCompte.set(false);
    if (lien) window.open(lien, '_blank', 'noopener,noreferrer');
  }

  private inviterAujourdhui(): boolean {
    try {
      const jour = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem(CLE_INVITATION) === jour) return false;
      localStorage.setItem(CLE_INVITATION, jour);
      return true;
    } catch {
      return false;
    }
  }

  declarer(): void {
    const id = this.offre()?.id;
    if (!id || this.declarationEnCours()) return;
    this.declarationEnCours.set(true);
    this.externes.declarer(id).subscribe({
      next: (r) => { this.declarationEnCours.set(false); this.declaree.set(true); this.notifications.succes(r.message); },
      error: (e) => { this.declarationEnCours.set(false); this.notifications.erreur(messageErreurApi(e, 'Impossible d\'ajouter cette offre à vos candidatures.')); },
    });
  }

  retirerDeclaration(): void {
    const id = this.offre()?.id;
    if (!id || this.declarationEnCours()) return;
    this.declarationEnCours.set(true);
    this.externes.retirer(id).subscribe({
      next: (r) => { this.declarationEnCours.set(false); this.declaree.set(false); this.notifications.info(r.message); },
      error: (e) => { this.declarationEnCours.set(false); this.notifications.erreur(messageErreurApi(e, 'Impossible de retirer cette offre.')); },
    });
  }

  /* ---------- Lot Confiance : règle d'or et signalement ---------- */
  readonly REGLE_OR = REGLE_OR;
  readonly REGLE_OR_PETIT_BOULOT = REGLE_OR_PETIT_BOULOT;
  readonly MOTIFS = MOTIFS_SIGNALEMENT;
  private signalementService = inject(SignalementService);
  /** Retour à cette offre après la connexion */
  readonly retourConnexion = computed(() => ({ returnUrl: this.dansEspace ? `/dashboardetudiant/offres/${this.offre()?.id ?? ''}` : `/offres/${this.offre()?.id ?? ''}` }));
  readonly fenetreSignalement = signal(false);
  readonly motif = signal<MotifSignalement | null>(null);
  readonly precision = signal('');
  readonly envoiSignalement = signal(false);
  readonly erreurSignalement = signal<string | null>(null);
  /** Signalement envoyé pendant cette visite */
  readonly signale = signal(false);

  ouvrirSignalement(): void {
    this.motif.set(null);
    this.precision.set('');
    this.erreurSignalement.set(null);
    this.fenetreSignalement.set(true);
  }

  fermerSignalement(): void {
    if (!this.envoiSignalement()) this.fenetreSignalement.set(false);
  }

  envoyerSignalement(): void {
    const motif = this.motif();
    const precision = this.precision().trim();
    if (!motif) { this.erreurSignalement.set('Choisissez ce qui ne va pas.'); return; }
    if (motif === 'autre' && !precision) { this.erreurSignalement.set('Expliquez en quelques mots ce qui ne va pas.'); return; }
    const id = this.offre()?.id;
    if (!id || this.envoiSignalement()) return;

    this.envoiSignalement.set(true);
    this.erreurSignalement.set(null);
    this.signalementService.signaler(Number(id), motif, precision || null).subscribe({
      next: (reponse) => {
        this.envoiSignalement.set(false);
        this.fenetreSignalement.set(false);
        this.signale.set(true);
        this.notifications.succes(reponse.message || 'Merci, votre signalement a été envoyé.');
      },
      error: (err) => {
        this.envoiSignalement.set(false);
        // Déjà signalée par cette personne : on le dit simplement et on ferme
        if (err?.status === 409) {
          this.fenetreSignalement.set(false);
          this.signale.set(true);
          this.notifications.info(messageErreurApi(err, 'Vous avez déjà signalé cette offre.'));
          return;
        }
        this.erreurSignalement.set(messageErreurApi(err, "Le signalement n'a pas pu être envoyé. Réessayez."));
      },
    });
  }

  /** Adresse de cette page, utilisée pour le partage */
  readonly lien = computed(() => `${this.seo.origine()}/offres/${this.offre()?.id ?? ''}`);
  private readonly texte = computed(() => {
    const o = this.offre();
    return o ? `${this.type().libelle} : ${o.titre} chez ${o.entreprise_nom || o.entreprise?.nom_entreprise || ''} (${o.location})` : '';
  });
  readonly lienWhatsapp = computed(() => `https://wa.me/?text=${encodeURIComponent(`${this.texte()}\n${this.lien()}`)}`);
  readonly lienLinkedin = computed(() => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(this.lien())}`);
  readonly lienFacebook = computed(() => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(this.lien())}`);
  /** Partage natif (menu du téléphone) quand le navigateur le propose */
  readonly partageNatif = typeof navigator !== 'undefined' && 'share' in navigator;

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.offreService.getOffrePublique(id).subscribe({
      next: (offre) => {
        this.offre.set(offre);
        this.chargement.set(false);
        if (this.navigateur) this.cvtheque.signalerVue(id).subscribe({ error: () => undefined });
        // Dans l'espace (page protégée), pas de fiche pour les moteurs de recherche
        if (!this.dansEspace) this.referencer(offre);
      },
      error: () => {
        this.introuvable.set(true);
        this.chargement.set(false);
        if (this.dansEspace) return;
        this.seo.introuvable();
        this.seo.definir({ titre: 'Offre introuvable', description: "Cette offre n'existe pas ou n'est plus disponible.", chemin: `/offres/${id}`, indexable: false }, this.parametres.p().nom_plateforme);
      },
    });

    // Candidat connecté : a-t-il déjà postulé ? (bouton « Voir ma candidature » au lieu de « Postuler »)
    if (this.auth.session()?.role === 'etudiant') {
      this.candidatureService.mesCandidatures().subscribe({
        next: (liste) => this.maCandidature.set(liste.find((c) => Number(c.offre_id) === id) ?? null),
        error: () => {},
      });
      this.externes.mesCandidatures().subscribe({
        next: (liste) => this.declaree.set(liste.some((c) => Number(c.offre?.id) === id)),
        error: () => {},
      });
    }
  }

  /** Point 2 : titre, aperçu de partage et fiche Google for Jobs (offre encore ouverte) */
  private referencer(offre: OffreModel): void {
    const entreprise = offre.entreprise_nom || offre.entreprise?.nom_entreprise || '';
    const lieu = lieuOffre(offre);
    const ouverte = offre.statut !== 'expire' && !offre.candidatures_closes;
    this.seo.definir(
      {
        titre: `${offre.titre} — ${entreprise}`,
        description: `${this.type().libelle} · ${entreprise} · ${lieu}. ${offre.description}`,
        chemin: `/offres/${offre.id}`,
        type: 'article',
        indexable: ouverte,
      },
      this.parametres.p().nom_plateforme
    );
    // Une bourse n'est pas un emploi, ni un petit boulot entre particuliers : pas de fiche « JobPosting »
    const fiche = ouverte && offre.type !== 'bourse' && offre.type !== 'petit_boulot';
    this.seo.donneesStructurees('ld-offre', fiche ? jobPosting(offre, this.seo.origine()) : null);
  }

  async copierLien(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.lien());
      this.notifications.succes('Lien copié : collez-le où vous voulez.');
    } catch {
      this.notifications.erreur('Copie impossible : sélectionnez l’adresse dans la barre du navigateur.');
    }
  }

  partager(): void {
    navigator.share?.({ title: this.offre()?.titre, text: this.texte(), url: this.lien() }).catch(() => {});
  }
}
