import { TPipe } from '../../shared/preferences/traduction';
import { PreferencesAffichage } from '../../shared/preferences/preferences-affichage';
import {
  AfterViewInit, Component, ElementRef, HostListener, OnInit, PLATFORM_ID, computed, inject, signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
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
import { NouveauMessage, PROFILS_CONTACT, ProfilContact } from '../../models/message-model/message-model';
import { messageErreurApi } from '../../shared/statut-candidature';
import { ParametresService } from '../../services/parametres/parametres-service';
import { EconomieDonnees } from '../../shared/preferences/economie';
import { Logo } from '../../shared/logo/logo';
import { comportementMenuMobile } from '../../shared/menu-mobile';
import { REGLE_OR } from '../../shared/signalement';

/** Espace de chaque rôle (bouton "Mon espace" quand on est connecté). */
const ESPACE_PAR_ROLE: Record<string, string> = {
  etudiant: '/dashboardetudiant',
  entreprise: '/entreprisedashboard',
  admin: '/admin',
};

/**
 * Les chiffres du bandeau n'apparaissent qu'à partir de ce nombre d'offres ouvertes :
 * « 0 offre, 0 entreprise » donne l'impression d'un site vide ou abandonné.
 */
export const SEUIL_CHIFFRES = 20;

import { ListeOffres } from '../../shared/liste-offres/liste-offres';
import { FiltresOffres } from '../../shared/liste-offres/filtres-offres';
import { CartesFormules } from '../../shared/formules/cartes-formules';
import { TarifsPublics, TarifsService } from '../../services/tarifs/tarifs-service';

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
/** Éditeur de la plateforme (lien du pied de page et données structurées) */
export const LIEN_EDITEUR = 'https://pariso.tech/';

@Component({
  selector: 'app-acceuil',
  standalone: true,
  // Point 2 : la page est rendue par le serveur (robots), puis redessinée dans le
  // navigateur, qui connaît la session (Se connecter / Mon espace)
  host: { ngSkipHydration: 'true' },
  imports: [TPipe, PreferencesAffichage, RouterLink, ReactiveFormsModule, Logo, ListeOffres, CartesFormules],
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
  /** Lot 10 : sans photos en mode économie de données */
  readonly economie = inject(EconomieDonnees);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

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
  /** Lot Confiance : règle d'or rappelée dans le pied de page */
  readonly REGLE_OR = REGLE_OR;
  readonly lienEditeur = LIEN_EDITEUR;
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
  /** Recherche et filtres de la liste (composant partagé avec l'espace candidat) */
  readonly filtres = new FiltresOffres();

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
  readonly profilsContact = PROFILS_CONTACT;
  readonly form = this.fb.nonNullable.group({
    profil: ['' as ProfilContact | ''],
    nom: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    sujet: ['', [Validators.required, Validators.minLength(3)]],
    message: ['', [Validators.required, Validators.minLength(10)]],
    site_web: [''], // piège anti-robots
  });

  /** Compte connecté : email et profil déjà remplis */
  private preremplirContact(): void {
    const s = this.session();
    if (!s || this.form.dirty) return;
    const profil: ProfilContact | '' = s.role === 'etudiant' ? 'candidat' : s.role === 'entreprise' ? (this.auth.estCabinet() ? 'cabinet' : 'entreprise') : '';
    this.form.patchValue({ email: s.email ?? '', profil });
  }

  // ---------------- Nos formules (prix lus dans le back-office) ----------------
  private tarifsService = inject(TarifsService);
  readonly tarifs = signal<TarifsPublics | null>(null);

  ngOnInit(): void {
    this.chargerOffres();
    this.preremplirContact();
    // Sans réponse de l'API, la section reste cachée
    this.tarifsService.charger().subscribe({ next: (t) => this.tarifs.set(t), error: () => this.tarifs.set(null) });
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
    // Référencement : qui édite le site (lien avec Pariso Tech) et ses réseaux
    const logo = this.parametres.logoUrl();
    this.seo.donneesStructurees('ld-organisation', {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: p.nom_plateforme,
      url: this.seo.origine() + '/',
      ...(logo ? { logo: logo.startsWith('/') ? this.seo.origine() + logo : logo } : {}),
      sameAs: [p.facebook, p.linkedin, p.instagram].filter((lien): lien is string => !!lien),
      parentOrganization: { '@type': 'Organization', name: 'Pariso Tech', url: LIEN_EDITEUR },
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
    this.filtres.changer(this.filtres.recherche, terme);
    this.allerA('stages');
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
    const v = this.form.getRawValue();
    const donnees: NouveauMessage = { ...v, profil: v.profil || null };
    this.messageService.sendmessage(donnees).subscribe({
      next: () => {
        this.envoiEnCours.set(false);
        this.notifications.succes('Message envoyé ! Un email de confirmation vient de partir, nous vous répondrons par email.');
        this.form.reset();
        this.preremplirContact();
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
