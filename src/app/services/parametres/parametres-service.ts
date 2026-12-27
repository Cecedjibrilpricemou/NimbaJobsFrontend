import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Observable, catchError, firstValueFrom, map, of, tap, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Une question / réponse de la FAQ. */
export interface QuestionFaq {
  q: string;
  r: string;
}

/**
 * Paramètres du site modifiables dans Admin > Paramètres.
 * Mêmes clés que App\Support\ParametresSite::DEFAUTS côté API.
 */
export interface ParametresSite {
  nom_plateforme: string;
  slogan: string;
  /** Point 10 : environnement de l'API (« staging » = préproduction, bandeau affiché) */
  environnement?: string;
  description_courte: string;
  titre_onglet: string;
  logo_url: string | null;
  /** Photos du site envoyées par l'admin (null = photo d'origine du site) */
  photo_accueil_1: string | null;
  photo_accueil_2: string | null;
  photo_accueil_3: string | null;
  photo_entreprises: string | null;
  photo_connexion: string | null;      // connexion et inscription des candidats
  photo_connexion_pro: string | null;  // connexion et inscription des entreprises
  telephone: string | null;
  email_contact: string | null;
  adresse: string | null;
  facebook: string | null;
  linkedin: string | null;
  instagram: string | null;
  whatsapp: string | null;
  accueil_titre_1: string;
  accueil_titre_2: string | null;
  accueil_sous_titre: string;
  etudiants_titre: string;
  etudiants_points: string[];
  entreprises_titre: string;
  entreprises_points: string[];
  cta_titre: string;
  cta_texte: string | null;
  faq: QuestionFaq[];
  /** Lot 3.1 premium : tarifs et numéros de paiement (null = pas encore en vente) */
  prix_pro_6?: number | string | null;
  prix_pro_12?: number | string | null;
  prix_entreprise_6?: number | string | null;
  prix_entreprise_12?: number | string | null;
  /** Lot C4 : Pass Cabinet (comptes cabinet seulement) */
  prix_cabinet_6?: number | string | null;
  prix_cabinet_12?: number | string | null;
  /** Lot 11.2 : formule candidat Plus */
  prix_plus_3?: number | string | null;
  prix_plus_12?: number | string | null;
  /** Lot 12 : rapport d'impact public (page /impact) */
  impact_public?: boolean;
  packs_credits?: { credits: number; prix: number }[];
  credits_par_mois_pro?: number | string;
  credits_par_mois_entreprise?: number | string;
  credits_par_mois_cabinet?: number | string;
  devise_tarifs?: string;
  paiement_orange_money?: string | null;
  paiement_mtn?: string | null;
  paiement_titulaire?: string | null;
}

/**
 * Valeurs de secours, affichées immédiatement au chargement (et si l'API
 * est injoignable). Identiques aux défauts de l'API.
 */
export const PARAMETRES_PAR_DEFAUT: ParametresSite = {
  nom_plateforme: 'Nimba Jobs',
  slogan: 'Stages et emplois partout en Afrique',
  description_courte: "La plateforme panafricaine de l'emploi : stages, premiers emplois et nouveaux postes pour les étudiants, les jeunes diplômés et les professionnels.",
  titre_onglet: 'Nimba Jobs — Stages et emplois en Afrique',
  logo_url: null,
  photo_accueil_1: null,
  photo_accueil_2: null,
  photo_accueil_3: null,
  photo_entreprises: null,
  photo_connexion: null,
  photo_connexion_pro: null,
  telephone: '+224 627 08 26 01',
  email_contact: null,
  adresse: 'Conakry, Guinée',
  facebook: null,
  linkedin: null,
  instagram: null,
  whatsapp: null,
  accueil_titre_1: 'Trouvez votre stage ou votre emploi.',
  accueil_titre_2: 'Recrutez vos futurs talents.',
  accueil_sous_titre: "Nimba Jobs met en relation les candidats de toute l'Afrique (étudiants, jeunes diplômés et professionnels) avec les entreprises qui recrutent. Postulez avec votre CV en quelques clics, ou publiez vos offres gratuitement.",
  etudiants_titre: 'Candidats : stage, premier emploi ou nouveau poste',
  etudiants_points: [],
  entreprises_titre: 'Entreprises & recruteurs',
  entreprises_points: [],
  cta_titre: 'Prêt à démarrer ?',
  cta_texte: "Créer un compte prend moins d'une minute. C'est gratuit.",
  faq: [],
};

/**
 * Service des paramètres du site.
 *  - chargé au démarrage de l'application (voir app.config.ts) ;
 *  - "p" est un signal : quand l'admin enregistre, TOUTES les pages
 *    affichées se mettent à jour immédiatement, sans recharger ;
 *  - le titre de l'onglet du navigateur suit "titre_onglet".
 */
/** Emplacements des photos du site (mêmes noms que l'API). */
export type EmplacementPhoto = 'accueil_1' | 'accueil_2' | 'accueil_3' | 'entreprises' | 'connexion' | 'connexion_pro';

/**
 * Photos d'origine (licence Pexels, voir public/images/accueil/CREDITS.md),
 * affichées tant que l'admin n'en a pas envoyé d'autres.
 */
export const PHOTOS_PAR_DEFAUT: Record<EmplacementPhoto, string> = {
  accueil_1: '/assets/images/accueil/etudiante.webp',
  accueil_2: '/assets/images/accueil/etudiant.webp',
  accueil_3: '/assets/images/accueil/diplomee.webp',
  entreprises: '/assets/images/accueil/recruteuse.webp',
  connexion: '/assets/images/accueil/diplomee.webp',
  connexion_pro: '/assets/images/accueil/recruteuse.webp',
};

/**
 * Lot tarifs : vrai quand aucune formule entreprise n'a de prix (ni pass Pro ou
 * Entreprise, ni pack de crédits). Dans ce cas les entreprises ne peuvent rien commander.
 */
export function aucunPrixEntreprise(p: ParametresSite): boolean {
  const fixe = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== '';
  const pass = [p.prix_pro_6, p.prix_pro_12, p.prix_entreprise_6, p.prix_entreprise_12, p.prix_cabinet_6, p.prix_cabinet_12].some(fixe);
  return !pass && !(p.packs_credits ?? []).length;
}

@Injectable({ providedIn: 'root' })
export class ParametresService {
  private http = inject(HttpClient);
  private titre = inject(Title);
  private url = `${environment.API_BASE}/parametres`;

  private readonly _p = signal<ParametresSite>(PARAMETRES_PAR_DEFAUT);
  /** Paramètres courants (lecture seule) */
  readonly p = this._p.asReadonly();

  /** URL complète du logo, ou null s'il n'y en a pas (icône par défaut) */
  readonly logoUrl = computed(() => {
    const chemin = this._p().logo_url;
    return chemin ? `${environment.API_BASE}${chemin}` : null;
  });

  /** Adresse de chaque photo du site : celle envoyée par l'admin, sinon la photo d'origine */
  readonly photos = computed(() => {
    const p = this._p();
    const photos = {} as Record<EmplacementPhoto, string>;
    for (const e of Object.keys(PHOTOS_PAR_DEFAUT) as EmplacementPhoto[]) {
      const chemin = p[`photo_${e}`];
      photos[e] = chemin ? `${environment.API_BASE}${chemin}` : PHOTOS_PAR_DEFAUT[e];
    }
    return photos;
  });

  /** Vrai une fois les paramètres reçus de l'API (et pas seulement les valeurs par défaut) */
  private readonly _recus = signal(false);

  /** Lot tarifs : paramètres reçus et aucun prix entreprise fixé (bandeau d'alerte admin) */
  readonly rienEnVente = computed(() => this._recus() && aucunPrixEntreprise(this._p()));

  /** Lien WhatsApp "wa.me" construit à partir du numéro */
  readonly lienWhatsapp = computed(() => {
    const numero = this._p().whatsapp?.replace(/[^0-9]/g, '');
    return numero ? `https://wa.me/${numero}` : null;
  });

  constructor() {
    effect(() => this.titre.setTitle(this._p().titre_onglet));
  }

  /**
   * Chargement au démarrage : on attend au plus 1,5 s pour éviter d'afficher
   * brièvement les anciens textes, sans bloquer l'appli si l'API est lente.
   */
  charger(): Promise<void> {
    return firstValueFrom(
      this.http.get<ParametresSite>(this.url).pipe(
        timeout(1500),
        tap((p) => this.appliquer(p)),
        map(() => undefined),
        catchError(() => {
          // API lente ou injoignable : valeurs par défaut, puis nouvel essai en arrière-plan
          this.http.get<ParametresSite>(this.url).subscribe({ next: (p) => this.appliquer(p), error: () => {} });
          return of(undefined);
        })
      )
    );
  }

  /** Admin : enregistre des paramètres (mise à jour partielle) */
  enregistrer(valeurs: Partial<ParametresSite>): Observable<ParametresSite> {
    return this.http
      .put<{ parametres: ParametresSite }>(this.url, valeurs)
      .pipe(map((r) => r.parametres), tap((p) => this.appliquer(p)));
  }

  /** Admin : envoie un nouveau logo (PNG, JPG ou WebP, 1 Mo max) */
  envoyerLogo(fichier: File): Observable<ParametresSite> {
    const donnees = new FormData();
    donnees.append('logo', fichier);
    return this.http
      .post<{ parametres: ParametresSite }>(`${this.url}/logo`, donnees)
      .pipe(map((r) => r.parametres), tap((p) => this.appliquer(p)));
  }

  /** Admin : supprime le logo (retour à l'icône par défaut) */
  supprimerLogo(): Observable<ParametresSite> {
    return this.http
      .delete<{ parametres: ParametresSite }>(`${this.url}/logo`)
      .pipe(map((r) => r.parametres), tap((p) => this.appliquer(p)));
  }

  /** Admin : envoie une photo du site (JPG, PNG ou WebP, 2 Mo max) */
  envoyerPhoto(emplacement: EmplacementPhoto, fichier: File): Observable<ParametresSite> {
    const donnees = new FormData();
    donnees.append('photo', fichier);
    return this.http
      .post<{ parametres: ParametresSite }>(`${this.url}/photos/${emplacement}`, donnees)
      .pipe(map((r) => r.parametres), tap((p) => this.appliquer(p)));
  }

  /** Admin : rétablit la photo d'origine du site */
  retablirPhoto(emplacement: EmplacementPhoto): Observable<ParametresSite> {
    return this.http
      .delete<{ parametres: ParametresSite }>(`${this.url}/photos/${emplacement}`)
      .pipe(map((r) => r.parametres), tap((p) => this.appliquer(p)));
  }

  private appliquer(p: ParametresSite): void {
    // L'environnement n'est renvoyé que par la lecture publique : on le garde après une modification
    this._p.set({ ...PARAMETRES_PAR_DEFAUT, environnement: this._p().environnement, ...p });
    this._recus.set(true);
  }
}
