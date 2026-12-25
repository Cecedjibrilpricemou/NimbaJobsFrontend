import { computed, Injectable, signal, WritableSignal } from '@angular/core';
import { OffreModel } from '../../models/offre/offre-model';
import { TypeOffre } from '../type-offre';

/** Nombre d'offres affichées avant « Voir plus ». */
export const OFFRES_PAR_PAGE = 8;

/**
 * État des filtres d'une liste d'offres (recherche, type, pays, mode, expérience).
 * L'accueil en crée un pour la page ; l'espace candidat garde le sien en mémoire
 * (FiltresEspaceCandidat) : au retour d'une offre, la recherche est intacte.
 */
export class FiltresOffres {
  readonly recherche = signal('');
  readonly pays = signal('');
  readonly mode = signal('');
  /** Expérience demandée (débutant, 2 à 5 ans, confirmé, cadre) */
  readonly experience = signal('');
  readonly type = signal<'' | TypeOffre>('');
  /** Par défaut on masque les offres expirées (candidatures closes) */
  readonly expirees = signal(false);
  readonly limite = signal(OFFRES_PAR_PAGE);

  readonly actifs = computed(
    () => !!(this.recherche() || this.pays() || this.mode() || this.experience() || this.type() || this.expirees())
  );

  /** Change un filtre et revient aux premières offres */
  changer<T>(filtre: WritableSignal<T>, valeur: T): void {
    filtre.set(valeur);
    this.limite.set(OFFRES_PAR_PAGE);
  }

  reinitialiser(): void {
    this.recherche.set('');
    this.pays.set('');
    this.mode.set('');
    this.experience.set('');
    this.type.set('');
    this.expirees.set(false);
    this.limite.set(OFFRES_PAR_PAGE);
  }

  voirPlus(): void {
    this.limite.update((n) => n + OFFRES_PAR_PAGE);
  }

  /** Offres filtrées : « À la une » d'abord (lot 3.2), puis ouvertes (en cours, à venir) */
  filtrer(offres: OffreModel[]): OffreModel[] {
    const terme = this.recherche().trim().toLowerCase();
    const ordre: Record<string, number> = { en_cours: 0, en_attente: 1, expire: 2 };
    return offres
      .filter((o) => this.expirees() || o.statut !== 'expire')
      .filter((o) => !this.pays() || o.pays === this.pays())
      .filter((o) => !this.mode() || (o.mode_travail ?? 'sur_site') === this.mode())
      .filter((o) => !this.experience() || o.experience === this.experience())
      .filter((o) => !this.type() || (o.type ?? 'stage') === this.type())
      .filter((o) => !terme || `${o.titre} ${o.description} ${o.entreprise_nom} ${o.domaine ?? ''} ${o.location ?? ''}`.toLowerCase().includes(terme))
      .sort((a, b) => (a.a_la_une ? -1 : ordre[a.statut] ?? 3) - (b.a_la_une ? -1 : ordre[b.statut] ?? 3));
  }
}

/**
 * Filtres de la page « Trouver une offre » de l'espace candidat, gardés en mémoire
 * pendant la visite (un jeu par compte : un autre compte ouvert dans le même onglet
 * ne retrouve pas la recherche du précédent).
 */
@Injectable({ providedIn: 'root' })
export class FiltresEspaceCandidat {
  private readonly parCompte = new Map<string, FiltresOffres>();

  pour(compte: string): FiltresOffres {
    let filtres = this.parCompte.get(compte);
    if (!filtres) {
      filtres = new FiltresOffres();
      this.parCompte.set(compte, filtres);
    }
    return filtres;
  }
}
