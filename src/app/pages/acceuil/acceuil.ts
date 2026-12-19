import { TPipe } from '../../shared/preferences/traduction';
import { PreferencesAffichage } from '../../shared/preferences/preferences-affichage';
import {
  AfterViewInit, Component, ElementRef, HostListener, OnInit, PLATFORM_ID, computed, inject, signal,
} from '@angular/core';
import { DatePipe, isPlatformBrowser } from '@angular/common';
import { Seo } from '../../shared/seo';
import { Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import { OffreService } from '../../services/offre/offre-service';
import { Messagesservice } from '../../services/message/messagesservice';
import { NotificationService } from '../../services/notification/notification-service';
import { EtudiantService } from '../../services/Inscription/etudiant-service';
import { EntrepriseService } from '../../services/Inscription/entreprise-service';
import { AuthService } from '../../services/Auth/auth-service';
import { OffreModel } from '../../models/offre/offre-model';
import { MessageModel } from '../../models/message-model/message-model';
import { infoStatutOffre } from '../../shared/statut-offre';
import { EXPERIENCES, infoExperience, infoTypeOffre, libellesCouverture, TypeOffre, TYPES_OFFRE } from '../../shared/type-offre';
import { messageErreurApi } from '../../shared/statut-candidature';
import { ParametresService } from '../../services/parametres/parametres-service';
import { Logo } from '../../shared/logo/logo';
import { comportementMenuMobile } from '../../shared/menu-mobile';

/** Espace de chaque rôle (bouton "Mon espace" quand on est connecté). */
const ESPACE_PAR_ROLE: Record<string, string> = {
  etudiant: '/dashboardetudiant',
  entreprise: '/entreprisedashboard',
  admin: '/admin',
};

/** Nombre d'offres affichées avant "Voir plus". */
const OFFRES_PAR_PAGE = 8;

/**
 * Les chiffres du bandeau n'apparaissent qu'à partir de ce nombre d'offres ouvertes :
 * « 0 offre, 0 entreprise » donne l'impression d'un site vide ou abandonné.
 */
export const SEUIL_CHIFFRES = 20;

import { infoMode, LieuOffrePipe, MODES_TRAVAIL, MontantPipe } from '../../shared/lieu-offre';

/**
 * Page d'accueil (refonte UX).
 *
 * Principes :
 *  - un message clair + deux actions principales dès le premier écran
 *    (Trouver un stage / Publier une offre) ;
 *  - des chiffres RÉELS tirés de l'API (offres ouvertes, entreprises,
 *    étudiants) au lieu de chiffres inventés ("+1000 étudiants satisfaits",
 *    "Résultats garantis") ;
 *  - recherche et filtres sur les offres, offres ouvertes d'abord ;
 *  - barre de navigation qui s'adapte à la session (Se connecter / Mon espace) ;
 *  - plus aucun lien mort (#!) ni forfait payant fictif sans paiement derrière.
 */
@Component({
  selector: 'app-acceuil',
  standalone: true,
  // Point 2 : la page est rendue par le serveur (robots), puis redessinée dans le
  // navigateur, qui connaît la session (Se connecter / Mon espace)
  host: { ngSkipHydration: 'true' },
  imports: [TPipe, PreferencesAffichage, RouterLink, ReactiveFormsModule, DatePipe, Logo, LieuOffrePipe],
  templateUrl: './acceuil.html',
  styleUrl: './acceuil.css',
})
export class Acceuil implements OnInit, AfterViewInit {
  private offreService = inject(OffreService);
  private messageService = inject(Messagesservice);
  private seo = inject(Seo);
  private navigateur = isPlatformBrowser(inject(PLATFORM_ID));
  private notifications = inject(NotificationService);
  private etudiantService = inject(EtudiantService);
  private entrepriseService = inject(EntrepriseService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly infoStatutOffre = infoStatutOffre;
  readonly infoTypeOffre = infoTypeOffre;
  readonly infoExperience = infoExperience;
  readonly libellesCouverture = libellesCouverture;
  readonly EXPERIENCES = EXPERIENCES;
  readonly TYPES_OFFRE = TYPES_OFFRE;
  /**
   * Raccourcis de recherche sous la barre du bandeau : les villes qui ont le plus d'offres
   * ouvertes. Tant qu'il y en a moins de 3, de grandes villes de plusieurs pays d'Afrique.
   */
  readonly VILLES = computed(() => {
    const compte = new Map<string, number>();
    for (const o of this.offres()) {
      const ville = o.location?.trim();
      if (ville && o.statut !== 'expire') compte.set(ville, (compte.get(ville) ?? 0) + 1);
    }
    const villes = [...compte.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).map(([v]) => v).slice(0, 5);
    return villes.length >= 3 ? villes : ['Conakry', 'Dakar', 'Abidjan', 'Douala', 'Lagos'];
  });

  /** Textes du site (nom, contact, bandeau, FAQ...) modifiables dans Admin > Paramètres */
  readonly parametres = inject(ParametresService);
  readonly p = this.parametres.p;
  /** Numéro sans espaces pour le lien "tel:" */
  readonly telephoneLien = computed(() => (this.p().telephone ?? '').replace(/[^0-9+]/g, ''));
  readonly annee = new Date().getFullYear(); // (un <script> ne s'exécute pas dans un template Angular)

  // ---------------- Session ----------------
  readonly session = this.auth.session;
  readonly lienEspace = computed(() => ESPACE_PAR_ROLE[this.session()?.role ?? ''] ?? '/connexion');

  // ---------------- Navigation ----------------
  readonly menuOuvert = signal(false);
  readonly navCollante = signal(false);

  constructor() {
    // Mobile : page bloquée derrière le menu ouvert, Échap pour le fermer
    comportementMenuMobile(this.menuOuvert, '.btn-burger');
  }

  // ---------------- Offres ----------------
  readonly offres = signal<OffreModel[]>([]);
  readonly chargementOffres = signal(true);
  readonly erreurOffres = signal(false);
  readonly recherche = signal('');
  /** Filtres panafricains : pays et mode de travail */
  readonly pays = signal('');
  readonly mode = signal('');
  /** Expérience demandée (débutant, 2 à 5 ans, confirmé, cadre) */
  readonly experience = signal('');
  readonly MODES_TRAVAIL = MODES_TRAVAIL;
  readonly infoMode = infoMode;
  /** Priorité 2 : filtre par type (stage, emploi, alternance, freelance) */
  readonly typeFiltre = signal<'' | TypeOffre>('');
  /** Par défaut on masque les offres expirées (candidatures closes) */
  readonly afficherExpirees = signal(false);
  readonly limite = signal(OFFRES_PAR_PAGE);

  /** Lieux proposés dans le filtre (tirés des offres existantes) */
  /** Pays présents dans les offres (filtre) */
  readonly paysOffres = computed(() =>
    [...new Set(this.offres().map((o) => o.pays).filter((p): p is string => !!p))].sort((a, b) => a.localeCompare(b, 'fr'))
  );

  /** Offres filtrées : ouvertes (en cours, à venir) d'abord, puis par date de publication */
  readonly offresFiltrees = computed(() => {
    const terme = this.recherche().trim().toLowerCase();
    const ordre: Record<string, number> = { en_cours: 0, en_attente: 1, expire: 2 };
    return this.offres()
      .filter((o) => this.afficherExpirees() || o.statut !== 'expire')
      .filter((o) => !this.pays() || o.pays === this.pays())
      .filter((o) => !this.mode() || (o.mode_travail ?? 'sur_site') === this.mode())
      .filter((o) => !this.experience() || o.experience === this.experience())
      .filter((o) => !this.typeFiltre() || (o.type ?? 'stage') === this.typeFiltre())
      .filter((o) => !terme || `${o.titre} ${o.description} ${o.entreprise_nom} ${o.domaine ?? ''} ${o.location ?? ''}`.toLowerCase().includes(terme))
      .sort((a, b) => (ordre[a.statut] ?? 3) - (ordre[b.statut] ?? 3));
  });
  readonly offresAffichees = computed(() => this.offresFiltrees().slice(0, this.limite()));
  readonly filtresActifs = computed(() => !!(this.recherche() || this.pays() || this.mode() || this.experience() || this.typeFiltre() || this.afficherExpirees()));

  /** Nombre d'offres ouvertes par type (affiché sur les pastilles du filtre) */
  compterType(type: '' | TypeOffre): number {
    return this.offres().filter((o) => (this.afficherExpirees() || o.statut !== 'expire') && (!type || (o.type ?? 'stage') === type)).length;
  }

  choisirType(type: '' | TypeOffre): void {
    this.typeFiltre.set(type);
    this.limite.set(OFFRES_PAR_PAGE);
  }

  // ---------------- Chiffres réels ----------------
  readonly stats = signal<{ offresOuvertes: number; entreprises: number; etudiants: number } | null>(null);
  readonly chiffresVisibles = computed(() => (this.stats()?.offresOuvertes ?? 0) >= SEUIL_CHIFFRES);

  // ---------------- Comment ça marche ----------------
  readonly profilEtapes = signal<'etudiant' | 'entreprise'>('etudiant');
  readonly etapes = {
    etudiant: [
      { icone: 'ri-user-add-line', titre: 'Créez votre compte', texte: 'Inscription gratuite avec votre email, puis complétez votre profil (filière, niveau, établissement).' },
      { icone: 'ri-search-eye-line', titre: 'Trouvez une offre', texte: 'Stage, emploi, alternance ou freelance : filtrez par type, mot-clé, pays et ville.' },
      { icone: 'ri-send-plane-line', titre: 'Postulez en 1 minute', texte: 'Une lettre de motivation, votre CV en PDF, et suivez le statut de chaque candidature.' },
    ],
    entreprise: [
      { icone: 'ri-building-2-line', titre: 'Inscrivez votre entreprise', texte: 'Votre compte est vérifié par l’administrateur avant activation, pour des offres fiables.' },
      { icone: 'ri-edit-box-line', titre: 'Publiez vos offres', texte: 'Titre, période, lieu, gratification : votre offre est en ligne immédiatement.' },
      { icone: 'ri-team-line', titre: 'Recrutez', texte: 'Lisez les lettres, téléchargez les CV et acceptez ou refusez les candidats en un clic.' },
    ],
  };

  // ---------------- FAQ (contenu : Admin > Paramètres) ----------------
  readonly questionOuverte = signal<number | null>(0);

  // ---------------- Contact ----------------
  readonly envoiEnCours = signal(false);
  readonly form = this.fb.nonNullable.group({
    nom: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    sujet: ['', [Validators.required, Validators.minLength(3)]],
    message: ['', [Validators.required, Validators.minLength(10)]],
  });

  ngOnInit(): void {
    this.chargerOffres();
    // Point 2 : description et aperçu de partage de la page d'accueil
    const p = this.p();
    this.seo.definir({ titre: p.titre_onglet, titreComplet: true, description: p.description_courte, chemin: '/' }, p.nom_plateforme);
    this.seo.donneesStructurees('ld-site', {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: p.nom_plateforme,
      url: this.seo.origine() + '/',
      description: p.description_courte,
      inLanguage: 'fr',
    });
  }

  chargerOffres(): void {
    this.chargementOffres.set(true);
    this.erreurOffres.set(false);
    forkJoin({
      offres: this.offreService.getOffresAccueil(),
      etudiants: this.etudiantService.getetudiantnombre().pipe(catchError(() => of({ nombre_etudiants: 0 }))),
      entreprises: this.entrepriseService.EntrepriseNumber().pipe(catchError(() => of({ nombre_entreprises: 0 }))),
    }).subscribe({
      next: ({ offres, etudiants, entreprises }) => {
        this.offres.set(offres);
        this.stats.set({
          offresOuvertes: offres.filter((o) => o.statut !== 'expire').length,
          entreprises: entreprises.nombre_entreprises,
          etudiants: etudiants.nombre_etudiants,
        });
        this.chargementOffres.set(false);
      },
      error: () => {
        this.erreurOffres.set(true);
        this.chargementOffres.set(false);
      },
    });
  }

  /** Recherche lancée depuis le bandeau : on applique le filtre et on descend aux offres */
  rechercherDepuisBandeau(terme: string): void {
    this.recherche.set(terme);
    this.limite.set(OFFRES_PAR_PAGE);
    this.allerA('stages');
  }

  reinitialiserFiltres(): void {
    this.recherche.set('');
    this.pays.set('');
    this.mode.set('');
    this.experience.set('');
    this.typeFiltre.set('');
    this.afficherExpirees.set(false);
    this.limite.set(OFFRES_PAR_PAGE);
  }

  voirPlus(): void {
    this.limite.update((n) => n + OFFRES_PAR_PAGE);
  }

  /** Défilement doux vers une section (et fermeture du menu mobile) */
  allerA(id: string): void {
    this.menuOuvert.set(false);
    this.elementRef.nativeElement.querySelector(`#${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  envoyer(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.envoiEnCours()) return;

    this.envoiEnCours.set(true);
    this.messageService.sendmessage(this.form.getRawValue() as unknown as MessageModel).subscribe({
      next: () => {
        this.envoiEnCours.set(false);
        this.notifications.succes('Message envoyé ! Nous vous répondrons par email.');
        this.form.reset();
      },
      error: (err) => {
        this.envoiEnCours.set(false);
        this.notifications.erreur(messageErreurApi(err, "Le message n'a pas pu être envoyé."));
      },
    });
  }

  invalide(nom: 'nom' | 'email' | 'sujet' | 'message'): boolean {
    const c = this.form.controls[nom];
    return c.touched && c.invalid;
  }

  // --------------------------------------------------------------------
  // Barre de navigation
  // --------------------------------------------------------------------

  /** Barre de navigation : transparente sur le bandeau, avec un fond après 50 px */
  @HostListener('window:scroll')
  surDefilement(): void {
    if (!this.navigateur) return;
    this.navCollante.set(window.scrollY >= 50);
  }

  ngAfterViewInit(): void {
    if (!this.navigateur) return; // rien à mesurer pendant le rendu serveur
    this.surDefilement();
  }
}
