import { Component, computed, effect, inject } from '@angular/core';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { BehaviorSubject, catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { TPipe, Traduction } from '../../shared/preferences/traduction';
import { EntetePublique } from '../../shared/entete-publique/entete-publique';
import { CarteOffre } from '../../shared/carte-offre/carte-offre';
import { CriteresOffres, OffreService, PageOffres } from '../../services/offre/offre-service';
import { ParametresService } from '../../services/parametres/parametres-service';
import { Seo } from '../../shared/seo';
import { EXPERIENCES, TYPES_FILTRE } from '../../shared/type-offre';
import { MODES_TRAVAIL } from '../../shared/lieu-offre';

/** Offres par page */
export const OFFRES_PAR_PAGE_PUBLIQUE = 12;

/** Titre de la page selon le type cherché (« Stages à Conakry ») */
const TITRES_TYPE: Record<string, string> = {
  stage: 'Stages', emploi: 'Emplois', alternance: 'Alternances', freelance: 'Missions freelance',
  bourse: 'Bourses', petit_boulot: 'Petits boulots',
};

type Etat = { etat: 'chargement' } | { etat: 'erreur' } | { etat: 'ok'; page: PageOffres };

/** Lit les critères dans l'adresse ; une valeur inconnue est ignorée (l'API la refuserait) */
export function lireCriteres(params: Params): CriteresOffres {
  const texte = (cle: string, max: number) => {
    const v = typeof params[cle] === 'string' ? params[cle].trim() : '';
    return v && v.length <= max ? v : undefined;
  };
  const parmi = (cle: string, valeurs: readonly string[]) => (valeurs.includes(params[cle]) ? (params[cle] as string) : undefined);
  const page = Number(params['page']);
  return {
    q: texte('q', 100),
    type: parmi('type', TYPES_FILTRE.map((t) => t.valeur)),
    pays: texte('pays', 60),
    ville: texte('ville', 100),
    mode: parmi('mode', MODES_TRAVAIL.map((m) => m.valeur)),
    experience: parmi('experience', EXPERIENCES.map((e) => e.valeur)),
    expirees: params['expirees'] === '1' || undefined,
    page: Number.isInteger(page) && page > 1 && page <= 1000 ? page : undefined,
  };
}

/** Paramètres d'adresse (sans les valeurs vides) */
export function versParametres(c: CriteresOffres): Params {
  const p: Params = {};
  for (const [cle, valeur] of Object.entries(c)) {
    if (valeur === true) p[cle] = '1';
    else if (valeur !== undefined && valeur !== '' && valeur !== false) p[cle] = String(valeur);
  }
  return p;
}

/**
 * Page publique /offres : toutes les offres, filtrées et paginées par l'API.
 * Rendue par le serveur (indexable) ; les filtres sont dans l'adresse
 * (/offres?type=stage&ville=Conakry&page=2), donc une recherche se partage.
 */
@Component({
  selector: 'app-offres',
  imports: [TPipe, RouterLink, EntetePublique, CarteOffre],
  templateUrl: './offres.html',
  styleUrl: './offres.css',
})
export class Offres {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private service = inject(OffreService);
  private seo = inject(Seo);
  private trad = inject(Traduction);
  readonly parametres = inject(ParametresService);

  readonly TYPES = TYPES_FILTRE;
  readonly MODES = MODES_TRAVAIL;
  readonly EXPERIENCES = EXPERIENCES;

  readonly criteres = toSignal(this.route.queryParams.pipe(map(lireCriteres)), { initialValue: {} as CriteresOffres });

  /** « Réessayer » relance la même recherche */
  private readonly essai = new BehaviorSubject(0);

  readonly resultat = toSignal(
    combineLatest([this.route.queryParams.pipe(map(lireCriteres)), this.essai]).pipe(
      switchMap(([c]) =>
        this.service.rechercherOffres(c, OFFRES_PAR_PAGE_PUBLIQUE).pipe(
          map((page): Etat => ({ etat: 'ok', page })),
          catchError(() => of<Etat>({ etat: 'erreur' })),
          startWith<Etat>({ etat: 'chargement' })
        )
      )
    ),
    { initialValue: { etat: 'chargement' } as Etat }
  );

  readonly page = computed(() => {
    const r = this.resultat();
    return r.etat === 'ok' ? r.page : null;
  });

  /** Un filtre est actif (hors numéro de page) */
  readonly actifs = computed(() => {
    const { page: _page, ...filtres } = this.criteres();
    return Object.values(filtres).some((v) => v !== undefined);
  });

  /** « Stages à Conakry », « Offres en Guinée »… */
  readonly titre = computed(() => {
    const c = this.criteres();
    const sujet = this.trad.t(c.type ? TITRES_TYPE[c.type] : 'Offres de stage et d\'emploi');
    if (c.ville) return this.trad.t('{sujet} à {lieu}', { sujet, lieu: c.ville });
    if (c.pays) return this.trad.t('{sujet} : {lieu}', { sujet, lieu: c.pays });
    return sujet;
  });

  /** Numéros de page affichés : 1 … 4 5 [6] 7 8 … 20 (null = points de suspension) */
  readonly numeros = computed(() => {
    const p = this.page();
    if (!p || p.last_page <= 1) return [];
    const courant = p.current_page, dernier = p.last_page;
    const liste: (number | null)[] = [];
    for (let n = 1; n <= dernier; n++) {
      if (n === 1 || n === dernier || Math.abs(n - courant) <= 2) liste.push(n);
      else if (liste[liste.length - 1] !== null) liste.push(null);
    }
    return liste;
  });

  constructor() {
    // Titre, description, adresse canonique et liste structurée (JSON-LD) à chaque recherche
    effect(() => {
      const r = this.resultat();
      if (r.etat === 'chargement') return;
      const c = this.criteres();
      const nom = this.parametres.p().nom_plateforme;
      const total = r.etat === 'ok' ? r.page.total : 0;
      // Adresse canonique : type, lieu et page seulement (le mot-clé libre n'est pas indexé)
      const canon = versParametres({ type: c.type, pays: c.pays, ville: c.ville, page: c.page });
      const requete = new URLSearchParams(canon).toString();
      this.seo.definir({
        titre: this.titre() + (c.page ? ` – ${this.trad.t('page {n}', { n: c.page })}` : ''),
        description: total
          ? this.trad.t('{n} offres ouvertes : stages, emplois, alternances et bourses. Postulez en ligne en quelques minutes.', { n: total })
          : 'Stages, emplois, alternances et bourses : les offres ouvertes, mises à jour chaque jour.',
        chemin: '/offres' + (requete ? `?${requete}` : ''),
        indexable: r.etat === 'ok' && total > 0 && !c.q && !c.expirees && !c.mode && !c.experience,
      }, nom);
      const origine = this.seo.origine();
      this.seo.donneesStructurees('ld-offres', r.etat === 'ok' && r.page.data.length ? {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        itemListElement: r.page.data.map((o, i) => ({
          '@type': 'ListItem',
          position: (r.page.current_page - 1) * r.page.per_page + i + 1,
          url: `${origine}/offres/${o.id}`,
          name: o.titre,
        })),
      } : null);
    });
  }

  /** Paramètres d'un lien : critères actuels + changement, retour à la page 1 */
  avec(changement: Partial<CriteresOffres>): Params {
    return versParametres({ ...this.criteres(), page: undefined, ...changement });
  }

  /** Paramètres du lien vers une page de résultats */
  versPage(n: number): Params {
    return versParametres({ ...this.criteres(), page: n > 1 ? n : undefined });
  }

  changer(changement: Partial<CriteresOffres>): void {
    this.router.navigate(['/offres'], { queryParams: this.avec(changement) });
  }

  rechercher(evenement: Event, terme: string): void {
    evenement.preventDefault();
    this.changer({ q: terme.trim().slice(0, 100) || undefined });
  }

  reessayer(): void {
    this.essai.next(this.essai.value + 1);
  }
}
