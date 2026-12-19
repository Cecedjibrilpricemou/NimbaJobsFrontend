/**
 * Profil candidat selon son type — mêmes listes que App\Support\ProfilCandidat (API).
 * Plateforme panafricaine : pays africains, système LMD, universités en saisie
 * libre (suggestions issues des établissements déjà saisis par les membres).
 */
export type TypeProfil = 'etudiant' | 'diplome' | 'professionnel';

export const PAYS = [
  'Afrique du Sud', 'Algérie', 'Angola', 'Bénin', 'Botswana', 'Burkina Faso', 'Burundi', 'Cabo Verde', 'Cameroun',
  'Comores', 'Congo', "Côte d'Ivoire", 'Djibouti', 'Égypte', 'Érythrée', 'Eswatini', 'Éthiopie', 'Gabon', 'Gambie',
  'Ghana', 'Guinée', 'Guinée équatoriale', 'Guinée-Bissau', 'Kenya', 'Lesotho', 'Libéria', 'Libye', 'Madagascar',
  'Malawi', 'Mali', 'Maroc', 'Maurice', 'Mauritanie', 'Mozambique', 'Namibie', 'Niger', 'Nigeria', 'Ouganda',
  'RD Congo', 'République centrafricaine', 'Rwanda', 'Sao Tomé-et-Principe', 'Sénégal', 'Seychelles',
  'Sierra Leone', 'Somalie', 'Soudan', 'Soudan du Sud', 'Tanzanie', 'Tchad', 'Togo', 'Tunisie', 'Zambie', 'Zimbabwe',
  'Autre pays',
];

/** Indicatif téléphonique de chaque pays (pré-rempli à l'inscription) */
export const INDICATIFS: Record<string, string> = {
  'Afrique du Sud': '+27', 'Algérie': '+213', 'Angola': '+244', 'Bénin': '+229', 'Botswana': '+267', 'Burkina Faso': '+226',
  'Burundi': '+257', 'Cabo Verde': '+238', 'Cameroun': '+237', 'Comores': '+269', 'Congo': '+242', "Côte d'Ivoire": '+225',
  'Djibouti': '+253', 'Égypte': '+20', 'Érythrée': '+291', 'Eswatini': '+268', 'Éthiopie': '+251', 'Gabon': '+241',
  'Gambie': '+220', 'Ghana': '+233', 'Guinée': '+224', 'Guinée équatoriale': '+240', 'Guinée-Bissau': '+245', 'Kenya': '+254',
  'Lesotho': '+266', 'Libéria': '+231', 'Libye': '+218', 'Madagascar': '+261', 'Malawi': '+265', 'Mali': '+223', 'Maroc': '+212',
  'Maurice': '+230', 'Mauritanie': '+222', 'Mozambique': '+258', 'Namibie': '+264', 'Niger': '+227', 'Nigeria': '+234',
  'Ouganda': '+256', 'RD Congo': '+243', 'République centrafricaine': '+236', 'Rwanda': '+250', 'Sao Tomé-et-Principe': '+239',
  'Sénégal': '+221', 'Seychelles': '+248', 'Sierra Leone': '+232', 'Somalie': '+252', 'Soudan': '+249', 'Soudan du Sud': '+211',
  'Tanzanie': '+255', 'Tchad': '+235', 'Togo': '+228', 'Tunisie': '+216', 'Zambie': '+260', 'Zimbabwe': '+263',
};

export const GENRES = [
  { valeur: 'Féminin', libelle: 'Femme', icone: 'ri-women-line' },
  { valeur: 'Masculin', libelle: 'Homme', icone: 'ri-men-line' },
];

export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Âge minimum pour s'inscrire (même règle que l'API) */
export const AGE_MIN = 15;

/** Années de naissance proposées : de (année - 15) à 1940 */
export function anneesNaissance(): number[] {
  const max = new Date().getFullYear() - AGE_MIN;
  return Array.from({ length: max - 1940 + 1 }, (_, i) => max - i);
}

/** Date AAAA-MM-JJ si elle existe vraiment (pas de 31 février), sinon null */
export function dateValide(jour: string | number, mois: string | number, annee: string | number): string | null {
  const j = Number(jour), m = Number(mois), a = Number(annee);
  if (!j || !m || !a) return null;
  const d = new Date(Date.UTC(a, m - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j) return null;
  return `${a}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
}

/** Âge minimum atteint à la date du jour */
export function ageSuffisant(dateIso: string): boolean {
  const [a, m, j] = dateIso.split('-').map(Number);
  const limite = new Date();
  limite.setFullYear(limite.getFullYear() - AGE_MIN);
  return new Date(a, m - 1, j) <= limite;
}

export const NIVEAUX_ETUDIANT = [
  { valeur: 'Licence 1', court: 'L1' }, { valeur: 'Licence 2', court: 'L2' }, { valeur: 'Licence 3', court: 'L3' },
  { valeur: 'Master 1', court: 'M1' }, { valeur: 'Master 2', court: 'M2' }, { valeur: 'Doctorat', court: 'Doctorat' },
];

export const DIPLOMES = ['Licence', 'Master', 'Doctorat'];

export const EXPERIENCES = [
  { valeur: '1-2', libelle: '1 à 2 ans' }, { valeur: '3-5', libelle: '3 à 5 ans' },
  { valeur: '6-10', libelle: '6 à 10 ans' }, { valeur: '10+', libelle: 'Plus de 10 ans' },
];

/** Années d'obtention proposées à un jeune diplômé (15 dernières années) */
export function anneesDiplome(): number[] {
  const annee = new Date().getFullYear();
  return Array.from({ length: 16 }, (_, i) => annee - i);
}

/** Textes et couleur propres à chaque profil (inscription, profil). */
export const PROFILS: Record<TypeProfil, {
  titre: string; accroche: string; section: string; sectionIcone: string; bouton: string;
}> = {
  etudiant: {
    titre: 'Trouvez le stage qui lance votre carrière.',
    accroche: 'Stages et alternances dans des entreprises vérifiées, partout en Afrique.',
    section: 'Votre parcours universitaire', sectionIcone: 'ri-book-open-line', bouton: 'Créer mon compte étudiant',
  },
  diplome: {
    titre: 'Décrochez votre premier emploi.',
    accroche: 'Mettez votre diplôme en avant auprès des recruteurs qui embauchent des profils juniors.',
    section: 'Votre diplôme', sectionIcone: 'ri-award-line', bouton: 'Créer mon compte jeune diplômé',
  },
  professionnel: {
    titre: 'Trouvez votre prochain poste.',
    accroche: 'Emplois et missions qui valorisent votre expérience, partout en Afrique.',
    section: 'Votre expérience', sectionIcone: 'ri-briefcase-4-line', bouton: 'Créer mon compte professionnel',
  },
};

/** Champs propres à chaque type (les autres sont désactivés dans les formulaires). */
export const CHAMPS_PAR_TYPE: Record<TypeProfil, string[]> = {
  etudiant: ['etablissement', 'faculte', 'filiere', 'niveau_etude'],
  diplome: ['niveau_etude', 'domaine', 'annee_diplome', 'etablissement'],
  professionnel: ['domaine', 'poste', 'experience'],
};

/** Champs facultatifs (tous les autres champs du type sont obligatoires). */
export const CHAMPS_FACULTATIFS: Partial<Record<TypeProfil, string[]>> = { diplome: ['etablissement'] };

export interface ProfilResume {
  type_profil?: string | null; pays?: string | null; niveau_etude?: string | null; filiere?: string | null;
  faculte?: string | null; etablissement?: string | null; domaine?: string | null; annee_diplome?: number | null;
  poste?: string | null; experience?: string | null;
}

/**
 * Résumé en une ligne, pour les entreprises et l'admin :
 *   « Master 1 · Informatique · Université Cheikh Anta Diop »
 *   « Master · Finance et comptabilité · diplômé en 2025 »
 *   « Comptable · Finance et comptabilité · 6 à 10 ans d'expérience »
 */
export function resumeProfil(p: ProfilResume | null | undefined): string {
  if (!p) return '';
  const morceaux = (() => {
    switch (p.type_profil) {
      case 'diplome':
        return [p.niveau_etude, p.domaine, p.annee_diplome ? `diplômé en ${p.annee_diplome}` : null];
      case 'professionnel': {
        const exp = EXPERIENCES.find((e) => e.valeur === p.experience)?.libelle;
        return [p.poste, p.domaine, exp ? `${exp} d'expérience` : null];
      }
      default:
        return [p.niveau_etude, p.filiere, p.etablissement];
    }
  })();
  return morceaux.filter(Boolean).join(' · ');
}
