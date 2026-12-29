import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { TPipe } from '../../shared/preferences/traduction';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { PAYS } from '../../shared/profil-candidat';
import { PAYS_DU_MONDE } from '../../shared/pays-du-monde';
import { libellesCouverture, TYPES_OFFRE, TypeOffre } from '../../shared/type-offre';
import {
  AnnonceCollectee, ChampsPublication, ChampsSource, CollecteOffresService, EtatIa, FormatSource, OffreRetiree, ReglagesIa, SourceOffre, StatutAnnonce,
} from '../../services/collecte-offres/collecte-offres-service';

type Onglet = StatutAnnonce | 'retirees' | 'sources';

/** Source proposée, ajoutée en un clic (puis vérifiée dans le formulaire) */
export interface SourceProposee {
  nom: string;
  url: string;
  pays: string | null;
  format?: FormatSource;
  type_offre?: TypeOffre;
}

/** Sites officiels proposés : flux ReliefWeb (ONU) des offres des ONG et agences, par pays */
export const SOURCES_PROPOSEES: SourceProposee[] = [
  { nom: 'ReliefWeb (ONU) - Guinée', url: 'https://reliefweb.int/jobs/rss.xml?advanced-search=%28C110%29', pays: 'Guinée' },
  { nom: 'ReliefWeb (ONU) - Sierra Leone', url: 'https://reliefweb.int/jobs/rss.xml?advanced-search=%28C211%29', pays: 'Sierra Leone' },
  { nom: 'ReliefWeb (ONU) - Libéria', url: 'https://reliefweb.int/jobs/rss.xml?advanced-search=%28C139%29', pays: 'Libéria' },
  { nom: 'ReliefWeb (ONU) - Sénégal', url: 'https://reliefweb.int/jobs/rss.xml?advanced-search=%28C208%29', pays: 'Sénégal' },
  { nom: 'ReliefWeb (ONU) - Mali', url: 'https://reliefweb.int/jobs/rss.xml?advanced-search=%28C149%29', pays: 'Mali' },
  { nom: "ReliefWeb (ONU) - Côte d'Ivoire", url: 'https://reliefweb.int/jobs/rss.xml?advanced-search=%28C69%29', pays: "Côte d'Ivoire" },
  { nom: 'ReliefWeb (ONU) - Burkina Faso', url: 'https://reliefweb.int/jobs/rss.xml?advanced-search=%28C46%29', pays: 'Burkina Faso' },
];

/**
 * Pages officielles de bourses, lues par l'IA. Vérifiées le 29/12/2026 :
 * autorisées par robots.txt, lisibles sans JavaScript, liens vers les bourses.
 */
export const BOURSES_PROPOSEES: SourceProposee[] = [
  { nom: 'Campus France Guinée - bourses', url: 'https://www.guinee.campusfrance.org/les-bourses-destinees-aux-etudiants-internationaux', pays: 'France' },
  { nom: 'Campus France - bourses pour étudiants étrangers', url: 'https://www.campusfrance.org/fr/bourses-etudiants-etrangers', pays: 'France' },
  { nom: 'Chevening (gouvernement britannique)', url: 'https://www.chevening.org/scholarships/', pays: 'Royaume-Uni' },
  { nom: 'Bourses du Commonwealth (Royaume-Uni)', url: 'https://cscuk.fcdo.gov.uk/scholarships/', pays: 'Royaume-Uni' },
  { nom: 'Türkiye Bursları (gouvernement turc)', url: 'https://www.turkiyeburslari.gov.tr/', pays: 'Turquie' },
  { nom: 'Mastercard Foundation Scholars', url: 'https://mastercardfdn.org/en/what-we-do/our-programs/mastercard-foundation-scholars-program/', pays: null },
  { nom: 'Banque islamique de développement - bourses', url: 'https://www.isdb.org/scholarships', pays: null },
].map((b) => ({ ...b, format: 'page' as const, type_offre: 'bourse' as const }));

/** Modèles de l'IA proposés, du moins cher au plus précis */
export const MODELES_IA: Record<string, string> = {
  'claude-haiku-5-5': 'Claude Haiku 5.5 : le moins cher',
  'claude-sonnet-5-6': 'Claude Sonnet 5.6 : intermédiaire',
  'claude-opus-5-6': 'Claude Opus 5.6 : le plus précis',
};

/**
 * Back-office — « Collecte d'offres » : sites officiels suivis chaque nuit et
 * annonces lues à valider. Rien n'est publié sans l'admin.
 */
@Component({
  selector: 'app-collecte-offres-admin',
  imports: [TPipe, DatePipe, DecimalPipe],
  templateUrl: './collecte-offres-admin.html',
  styleUrl: './collecte-offres-admin.css',
})
export class CollecteOffresAdmin implements OnInit {
  private service = inject(CollecteOffresService);
  private notifications = inject(NotificationService);

  readonly TYPES = TYPES_OFFRE;
  readonly PAYS_AFRIQUE = PAYS;
  readonly PAYS_MONDE = PAYS_DU_MONDE;
  readonly ONGLETS: { valeur: Onglet; libelle: string }[] = [
    { valeur: 'a_valider', libelle: 'À valider' },
    { valeur: 'publiee', libelle: 'Publiées' },
    { valeur: 'rejetee', libelle: 'Rejetées' },
    { valeur: 'retirees', libelle: 'Retirées' },
    { valeur: 'sources', libelle: 'Sources' },
  ];

  readonly onglet = signal<Onglet>('a_valider');
  readonly chargement = signal(true);
  readonly annonces = signal<AnnonceCollectee[]>([]);
  /** Offres reprises retirées du site (onglet « Retirées ») */
  readonly retirees = signal<OffreRetiree[]>([]);
  readonly page = signal(1);
  readonly dernierePage = signal(1);
  readonly total = signal(0);
  readonly sources = signal<SourceOffre[]>([]);
  readonly enCours = signal<string | null>(null);

  /** Annonce ouverte dans le formulaire « Modifier puis publier » */
  readonly edition = signal<number | null>(null);
  readonly brouillon = signal<ChampsPublication | null>(null);
  readonly erreurs = signal<Record<string, string>>({});

  /** Formulaire d'ajout ou de modification d'une source */
  readonly formulaireSource = signal<(ChampsSource & { id: number | null }) | null>(null);
  readonly erreursSource = signal<Record<string, string>>({});
  readonly suppression = signal<number | null>(null);

  /** Lecture par l'IA (pages web) */
  readonly MODELES_IA = MODELES_IA;
  readonly ia = signal<EtatIa | null>(null);
  readonly reglagesIa = signal<ReglagesIa | null>(null);
  readonly erreursIa = signal<Record<string, string>>({});

  readonly aValider = computed(() => this.sources().reduce((n, s) => n + s.a_valider, 0));
  readonly propositions = computed(() => SOURCES_PROPOSEES.filter((p) => !this.sources().some((s) => s.url === p.url)));
  readonly boursesProposees = computed(() => BOURSES_PROPOSEES.filter((p) => !this.sources().some((s) => s.url === p.url)));

  ngOnInit(): void {
    this.chargerSources();
    this.chargerIa();
    this.choisir('a_valider');
  }

  choisir(onglet: Onglet): void {
    this.onglet.set(onglet);
    this.edition.set(null);
    if (onglet === 'sources') {
      this.chargerSources();
      this.chargerIa();
      return;
    }
    this.chargerAnnonces(1);
  }

  chargerAnnonces(page: number): void {
    const statut = this.onglet();
    if (statut === 'sources') return;
    this.chargement.set(true);
    if (statut === 'retirees') {
      this.service.retirees(page).subscribe({
        next: (r) => {
          this.retirees.set(r.data);
          this.page.set(r.current_page);
          this.dernierePage.set(r.last_page);
          this.total.set(r.total);
          this.chargement.set(false);
        },
        error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'Les offres retirées n\'ont pas pu être chargées.')); },
      });
      return;
    }
    this.service.annonces(statut, page).subscribe({
      next: (r) => {
        this.annonces.set(r.data);
        this.page.set(r.current_page);
        this.dernierePage.set(r.last_page);
        this.total.set(r.total);
        this.chargement.set(false);
      },
      error: (e) => {
        this.chargement.set(false);
        this.notifications.erreur(messageErreurApi(e, 'Les annonces n\'ont pas pu être chargées.'));
      },
    });
  }

  chargerSources(): void {
    this.service.sources().subscribe({
      next: (r) => { this.sources.set(r.sources); if (this.onglet() === 'sources') this.chargement.set(false); },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'Les sources n\'ont pas pu être chargées.')); },
    });
  }

  chargerIa(): void {
    this.service.etatIa().subscribe({
      next: (r) => this.ia.set(r),
      error: (e) => this.notifications.erreur(messageErreurApi(e, 'La lecture par l\'IA n\'a pas pu être chargée.')),
    });
  }

  /** Où en est la traduction par l'IA d'une annonce de flux */
  traduction(a: AnnonceCollectee): { texte: string; icone: string; alerte: boolean } | null {
    switch (a.traduction) {
      case 'a_faire':
        return this.ia() && !this.ia()!.cle_presente
          ? { texte: 'À traduire : la clé de l\'IA n\'est pas configurée', icone: 'ri-key-2-line', alerte: true }
          : { texte: 'Traduction en cours', icone: 'ri-translate-2', alerte: false };
      case 'en_cours':
        return { texte: 'Traduction en cours', icone: 'ri-translate-2', alerte: false };
      case 'faite':
        return { texte: 'Traduite et résumée par l\'IA : vérifiez avant de publier', icone: 'ri-sparkling-line', alerte: false };
      case 'echec':
        return { texte: 'Traduction impossible : corrigez l\'annonce avant de publier', icone: 'ri-error-warning-line', alerte: true };
      default:
        return null;
    }
  }

  couverture(a: AnnonceCollectee): string {
    return a.type === 'bourse' ? libellesCouverture(a.couverture).map((c) => c.libelle).join(', ') : '';
  }

  lieu(a: AnnonceCollectee): string {
    return [a.location, a.pays].filter(Boolean).join(', ');
  }

  libelleType(type: string): string {
    return this.TYPES.find((t) => t.valeur === type)?.libelle ?? type;
  }

  badgeType(type: string): string {
    return this.TYPES.find((t) => t.valeur === type)?.badge ?? 'badge-type';
  }

  /** Il manque une information : on passe d'abord par « Modifier puis publier » */
  incomplete(a: AnnonceCollectee): boolean {
    return !a.organisme || !a.pays || !a.resume || !this.paysValide(a.type, a.pays);
  }

  paysValide(type: string, pays: string | null): boolean {
    if (!pays) return false;
    return type === 'bourse' ? this.PAYS_MONDE.some((g) => g.pays.includes(pays)) : this.PAYS_AFRIQUE.includes(pays);
  }

  // ----- Annonces -----

  publierDirect(a: AnnonceCollectee): void {
    if (this.incomplete(a)) {
      this.ouvrirEdition(a);
      return;
    }
    this.envoyer(a, this.champsDe(a));
  }

  ouvrirEdition(a: AnnonceCollectee): void {
    this.erreurs.set({});
    this.brouillon.set(this.champsDe(a));
    this.edition.set(a.id);
  }

  modifier<K extends keyof ChampsPublication>(champ: K, valeur: ChampsPublication[K]): void {
    const b = this.brouillon();
    if (!b) return;
    const suivant = { ...b, [champ]: valeur };
    // Le pays d'une bourse est pris dans la liste du monde, les autres offres restent en Afrique
    if (champ === 'type' && !this.paysValide(String(valeur), suivant.pays)) suivant.pays = '';
    this.brouillon.set(suivant);
  }

  publierBrouillon(a: AnnonceCollectee): void {
    const b = this.brouillon();
    if (!b) return;
    const erreurs: Record<string, string> = {};
    if (!b.titre.trim()) erreurs['titre'] = 'Indiquez le titre.';
    if (!b.organisme.trim()) erreurs['organisme'] = 'Indiquez l\'organisme qui recrute.';
    if (!this.paysValide(b.type, b.pays)) erreurs['pays'] = 'Choisissez un pays de la liste.';
    if (!b.resume.trim()) erreurs['resume'] = 'Écrivez un court résumé de l\'annonce.';
    this.erreurs.set(erreurs);
    if (Object.keys(erreurs).length) return;
    this.envoyer(a, { ...b, titre: b.titre.trim(), organisme: b.organisme.trim(), resume: b.resume.trim(), location: b.location?.trim() || null, date_limite: b.date_limite || null });
  }

  retirer(a: AnnonceCollectee): void {
    this.enCours.set('annonce-' + a.id);
    this.service.retirer(a.id).subscribe({
      next: (r) => this.apresDecision(r.message),
      error: (e) => this.echec(e, 'L\'offre n\'a pas pu être retirée.'),
    });
  }

  remettre(o: OffreRetiree): void {
    this.enCours.set('retiree-' + o.id);
    this.service.remettre(o.id).subscribe({
      next: (r) => this.apresDecision(r.message),
      error: (e) => this.echec(e, 'L\'offre n\'a pas pu être remise en ligne.'),
    });
  }

  /** Taux de rejet affiché dans l'alerte qualité */
  tauxRejet(s: SourceOffre): number {
    const st = s.stats;
    return st && st.publiees + st.rejetees ? Math.round((100 * st.rejetees) / (st.publiees + st.rejetees)) : 0;
  }

  rejeter(a: AnnonceCollectee): void {
    this.enCours.set('annonce-' + a.id);
    this.service.rejeter(a.id).subscribe({
      next: (r) => this.apresDecision(r.message),
      error: (e) => this.echec(e, 'L\'annonce n\'a pas pu être rejetée.'),
    });
  }

  private envoyer(a: AnnonceCollectee, champs: ChampsPublication): void {
    this.enCours.set('annonce-' + a.id);
    this.service.publier(a.id, champs).subscribe({
      next: (r) => this.apresDecision(r.message),
      error: (e) => {
        const erreurs = e?.error?.errors as Record<string, string[]> | undefined;
        if (erreurs && this.edition() !== a.id) this.ouvrirEdition(a);
        if (erreurs) this.erreurs.set(Object.fromEntries(Object.entries(erreurs).map(([k, v]) => [k, v[0]])));
        this.echec(e, 'L\'offre n\'a pas pu être publiée.');
      },
    });
  }

  private champsDe(a: AnnonceCollectee): ChampsPublication {
    return { titre: a.titre, organisme: a.organisme ?? '', type: a.type, pays: a.pays ?? '', location: a.location,
      date_limite: a.date_limite, resume: a.resume ?? '' };
  }

  private apresDecision(message: string): void {
    this.enCours.set(null);
    this.edition.set(null);
    this.notifications.succes(message);
    const restantes = this.onglet() === 'retirees' ? this.retirees().length : this.annonces().length;
    this.chargerAnnonces(restantes === 1 && this.page() > 1 ? this.page() - 1 : this.page());
    this.chargerSources();
  }

  // ----- Sources -----

  nouvelleSource(proposee?: SourceProposee): void {
    this.erreursSource.set({});
    this.formulaireSource.set({ id: null, nom: proposee?.nom ?? '', format: proposee?.format ?? 'rss', url: proposee?.url ?? '',
      type_offre: proposee?.type_offre ?? 'emploi', pays: proposee ? proposee.pays : 'Guinée', active: true, traduire: true, publier_auto: false });
  }

  modifierSource(s: SourceOffre): void {
    this.erreursSource.set({});
    this.formulaireSource.set({ id: s.id, nom: s.nom, format: s.format, url: s.url, type_offre: s.type_offre, pays: s.pays, active: s.active, traduire: s.traduire, publier_auto: s.publier_auto });
  }

  champSource<K extends keyof ChampsSource>(champ: K, valeur: ChampsSource[K]): void {
    const f = this.formulaireSource();
    if (f) this.formulaireSource.set({ ...f, [champ]: valeur });
  }

  enregistrerSource(): void {
    const f = this.formulaireSource();
    if (!f) return;
    const champs: ChampsSource = { nom: f.nom.trim(), format: f.format, url: f.url.trim(), type_offre: f.type_offre, pays: f.pays || null, active: f.active, traduire: f.traduire, publier_auto: f.publier_auto };
    this.enCours.set('source');
    const requete = f.id ? this.service.modifierSource(f.id, champs) : this.service.creerSource(champs);
    requete.subscribe({
      next: (r) => { this.enCours.set(null); this.formulaireSource.set(null); this.notifications.succes(r.message); this.chargerSources(); },
      error: (e) => {
        const erreurs = e?.error?.errors as Record<string, string[]> | undefined;
        this.erreursSource.set(erreurs ? Object.fromEntries(Object.entries(erreurs).map(([k, v]) => [k, v[0]])) : {});
        this.echec(e, 'La source n\'a pas pu être enregistrée.');
      },
    });
  }

  basculer(s: SourceOffre): void {
    this.enCours.set('source-' + s.id);
    this.service.modifierSource(s.id, { nom: s.nom, format: s.format, url: s.url, type_offre: s.type_offre, pays: s.pays, active: !s.active, traduire: s.traduire, publier_auto: s.publier_auto }).subscribe({
      next: () => { this.enCours.set(null); this.notifications.succes(s.active ? 'Source mise en pause.' : 'Source reprise.'); this.chargerSources(); },
      error: (e) => this.echec(e, 'La source n\'a pas pu être modifiée.'),
    });
  }

  collecter(s: SourceOffre): void {
    this.enCours.set('source-' + s.id);
    this.service.collecter(s.id).subscribe({
      next: (r) => { this.enCours.set(null); this.notifications.succes(r.message); this.chargerSources(); if (s.format === 'page') this.chargerIa(); },
      error: (e) => { this.echec(e, 'La lecture du site a échoué.'); this.chargerSources(); },
    });
  }

  supprimer(s: SourceOffre): void {
    this.enCours.set('source-' + s.id);
    this.service.supprimerSource(s.id).subscribe({
      next: (r) => { this.enCours.set(null); this.suppression.set(null); this.notifications.succes(r.message); this.chargerSources(); },
      error: (e) => this.echec(e, 'La source n\'a pas pu être supprimée.'),
    });
  }

  // ----- Lecture par l'IA -----

  ouvrirReglagesIa(): void {
    const ia = this.ia();
    if (!ia) return;
    this.erreursIa.set({});
    this.reglagesIa.set({ modele: ia.modele, limite_jour: ia.limite_jour, budget_mois: ia.budget_mois, resume_email: ia.resume_email ?? true });
  }

  champIa<K extends keyof ReglagesIa>(champ: K, valeur: ReglagesIa[K]): void {
    const r = this.reglagesIa();
    if (r) this.reglagesIa.set({ ...r, [champ]: valeur });
  }

  enregistrerIa(): void {
    const r = this.reglagesIa();
    if (!r) return;
    this.enCours.set('ia');
    this.service.reglerIa(r).subscribe({
      next: (etat) => { this.enCours.set(null); this.reglagesIa.set(null); this.ia.set(etat); this.notifications.succes(etat.message); },
      error: (e) => {
        const erreurs = e?.error?.errors as Record<string, string[]> | undefined;
        this.erreursIa.set(erreurs ? Object.fromEntries(Object.entries(erreurs).map(([k, v]) => [k, v[0]])) : {});
        this.echec(e, 'Les réglages n\'ont pas pu être enregistrés.');
      },
    });
  }

  private echec(e: unknown, parDefaut: string): void {
    this.enCours.set(null);
    this.notifications.erreur(messageErreurApi(e, parDefaut));
  }
}
