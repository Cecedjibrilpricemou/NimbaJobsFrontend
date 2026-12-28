import { Traduction } from './preferences/traduction';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID, REQUEST, RESPONSE_INIT } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { SITE_URL } from '../interceptors/api-serveur';
import { ParametresService } from '../services/parametres/parametres-service';

export interface InfosPage {
  titre: string;
  description: string;
  /** Chemin de la page, ex. "/offres/12" (sert à l'adresse canonique) */
  chemin: string;
  type?: 'website' | 'article';
  /** false = page à ne pas indexer (offre expirée, introuvable…) */
  indexable?: boolean;
  /** true = "titre" est déjà le titre complet de l'onglet (sans " | nom du site") */
  titreComplet?: boolean;
}

/**
 * Image des aperçus de partage (1200 × 630, aux couleurs du site). Photo
 * Pexels « diplomee » de l'accueil (voir public/images/accueil/CREDITS.md).
 */
export const IMAGE_PARTAGE = { chemin: '/assets/partage.jpg', largeur: 1200, hauteur: 630 };

/**
 * Point 2 (référencement) — titre, description, aperçus de partage
 * (WhatsApp, Facebook, LinkedIn, X) et données structurées (JSON-LD).
 * Rendu par le serveur : les robots et les aperçus de liens les lisent
 * sans exécuter le JavaScript.
 */
@Injectable({ providedIn: 'root' })
export class Seo {
  private titre = inject(Title);
  private meta = inject(Meta);
  private document = inject(DOCUMENT);
  private navigateur = isPlatformBrowser(inject(PLATFORM_ID));
  private requete = inject(REQUEST, { optional: true });
  private reponse = inject(RESPONSE_INIT, { optional: true });
  private siteUrl = inject(SITE_URL, { optional: true });
  private trad = inject(Traduction);

  /** Adresse du site (https://exemple.com), côté navigateur comme côté serveur */
  origine(): string {
    if (this.navigateur) return this.document.location.origin;
    if (this.siteUrl) return this.siteUrl;
    if (this.requete) return new URL(this.requete.url).origin;
    return '';
  }

  /** Remplit les balises de la page et les aperçus de partage */
  definir(page: InfosPage, nomSite: string): void {
    // Point 12 : titres et descriptions fixes traduits (les textes venant de l'API restent tels quels)
    page = { ...page, titre: this.trad.t(page.titre), description: this.trad.t(page.description) };
    const titre = page.titreComplet ? page.titre : `${page.titre} | ${nomSite}`;
    const description = resumer(page.description, 160);
    const adresse = this.origine() + page.chemin;

    // Nouvelle page : on retire les données structurées de la page précédente
    this.document.head.querySelectorAll('script[data-seo]').forEach((s) => s.remove());
    this.titre.setTitle(titre);
    this.balise('name', 'description', description);
    this.balise('name', 'robots', page.indexable === false ? 'noindex, follow' : 'index, follow');
    this.balise('property', 'og:site_name', nomSite);
    this.balise('property', 'og:type', page.type ?? 'website');
    this.balise('property', 'og:title', page.titre);
    this.balise('property', 'og:description', description);
    this.balise('property', 'og:url', adresse);
    this.balise('property', 'og:locale', 'fr_FR');
    this.balise('property', 'og:image', this.origine() + IMAGE_PARTAGE.chemin);
    this.balise('property', 'og:image:width', String(IMAGE_PARTAGE.largeur));
    this.balise('property', 'og:image:height', String(IMAGE_PARTAGE.hauteur));
    this.balise('property', 'og:image:alt', nomSite);
    this.balise('name', 'twitter:card', 'summary_large_image');
    this.balise('name', 'twitter:title', page.titre);
    this.balise('name', 'twitter:description', description);
    this.balise('name', 'twitter:image', this.origine() + IMAGE_PARTAGE.chemin);
    this.canonique(adresse);
  }

  /**
   * Page de compte (connexion, inscription, mot de passe oublié…) : son
   * propre titre, jamais dans les résultats de recherche.
   */
  pagePrivee(titre: string, nomSite: string): void {
    this.document.head.querySelectorAll('script[data-seo]').forEach((s) => s.remove());
    this.titre.setTitle(`${this.trad.t(titre)} | ${nomSite}`);
    this.balise('name', 'robots', 'noindex, nofollow');
    this.document.head.querySelector('link[rel="canonical"]')?.remove();
  }

  /** Données structurées (ex. JobPosting pour Google for Jobs) ; null = retire le bloc */
  donneesStructurees(id: string, donnees: object | null): void {
    const existant = this.document.getElementById(id);
    existant?.remove();
    if (!donnees) return;
    const script = this.document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    script.setAttribute('data-seo', '');
    // "<" échappé : un texte saisi ne peut pas refermer la balise <script>
    script.textContent = JSON.stringify(donnees).replace(/</g, '\\u003c');
    this.document.head.appendChild(script);
  }

  /** Côté serveur : renvoie un vrai code 404 aux robots pour une page introuvable */
  introuvable(): void {
    if (this.reponse) this.reponse.status = 404;
  }

  private balise(attribut: 'name' | 'property', cle: string, contenu: string): void {
    this.meta.updateTag({ [attribut]: cle, content: contenu }, `${attribut}="${cle}"`);
  }

  private canonique(adresse: string): void {
    let lien = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!lien) {
      lien = this.document.createElement('link');
      lien.rel = 'canonical';
      this.document.head.appendChild(lien);
    }
    lien.href = adresse;
  }
}

/**
 * Page de compte : à appeler à la création du composant (contexte d'injection).
 * Exemple : `private readonly _seo = pageDeCompte('Mot de passe oublié');`
 */
export function pageDeCompte(titre: string): true {
  inject(Seo).pagePrivee(titre, inject(ParametresService).p().nom_plateforme);
  return true;
}

/** Texte brut sur une ligne, coupé proprement à "max" caractères */
export function resumer(texte: string | null | undefined, max: number): string {
  const propre = (texte ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (propre.length <= max) return propre;
  const coupe = propre.slice(0, max - 1);
  return coupe.slice(0, coupe.lastIndexOf(' ') > max * 0.6 ? coupe.lastIndexOf(' ') : coupe.length) + '…';
}
