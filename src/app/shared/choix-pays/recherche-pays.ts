import { GroupePays } from '../pays-du-monde';

/** Texte sans accents ni ponctuation, en minuscules : « Côte d'Ivoire » -> « cote d ivoire » */
export function normaliser(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Autres noms courants d'un pays (sigle, ancien nom, nom anglais) : « usa » trouve
 * les États-Unis, « rdc » la RD Congo, « germany » l'Allemagne.
 */
const AUTRES_NOMS: Record<string, string[]> = {
  'États-Unis': ['usa', 'us', 'etats unis d amerique', 'amerique', 'united states'],
  'Royaume-Uni': ['uk', 'angleterre', 'grande bretagne', 'ecosse', 'england', 'united kingdom'],
  'Pays-Bas': ['hollande', 'netherlands'],
  'Allemagne': ['germany'],
  'Espagne': ['spain'],
  'Italie': ['italy'],
  'Belgique': ['belgium'],
  'Suisse': ['switzerland'],
  'Chine': ['china'],
  'Japon': ['japan'],
  'Inde': ['india'],
  'Russie': ['russia'],
  'Turquie': ['turkey', 'turkiye'],
  'Birmanie': ['myanmar'],
  'République tchèque': ['tchequie', 'czech'],
  'Viêt Nam': ['vietnam'],
  'Émirats arabes unis': ['eau', 'emirats', 'dubai', 'uae'],
  'RD Congo': ['rdc', 'kinshasa', 'congo kinshasa', 'republique democratique du congo'],
  'Congo': ['brazzaville', 'congo brazzaville'],
  "Côte d'Ivoire": ['ivory coast', 'rci'],
  'Cabo Verde': ['cap vert'],
  'Eswatini': ['swaziland'],
  'République centrafricaine': ['centrafrique', 'rca'],
  'Maurice': ['ile maurice', 'mauritius'],
  'Afrique du Sud': ['south africa'],
  'Maroc': ['morocco'],
  'Égypte': ['egypt'],
  'Corée du Sud': ['south korea'],
  'Arabie saoudite': ['saudi arabia'],
};

export interface OptionPays {
  pays: string;
  /** Position dans la liste affichée (navigation au clavier) */
  index: number;
}
export interface ResultatGroupe {
  continent: string;
  options: OptionPays[];
}

/**
 * Pays qui correspondent à la saisie, par continent. Un nom qui commence par la saisie
 * passe avant un nom qui la contient (« ma » : Madagascar, Malawi… avant Guatemala),
 * et le continent du meilleur résultat passe en premier (« can » : Canada avant Vatican).
 */
export function chercherPays(groupes: readonly GroupePays[], saisie: string): ResultatGroupe[] {
  const terme = normaliser(saisie);
  let index = 0;
  const trouves: (ResultatGroupe & { meilleur: number })[] = [];
  for (const groupe of groupes) {
    const pays = groupe.pays
      .map((p) => ({ pays: p, rang: rang(p, terme) }))
      .filter((p) => p.rang < 3)
      .sort((a, b) => a.rang - b.rang);
    if (pays.length) {
      trouves.push({ continent: groupe.continent, meilleur: pays[0].rang, options: pays.map((p) => ({ pays: p.pays, index: 0 })) });
    }
  }
  // Tri stable : à égalité, l'ordre des continents (Afrique d'abord) est gardé
  const resultats: ResultatGroupe[] = trouves
    .sort((a, b) => a.meilleur - b.meilleur)
    .map(({ continent, options }) => ({ continent, options }));
  // Numérotation dans l'ordre d'affichage
  for (const g of resultats) for (const o of g.options) o.index = index++;
  return resultats;
}

/** 0 : le nom commence par la saisie ; 1 : un mot ou un autre nom commence par elle ; 2 : la contient ; 3 : non */
function rang(pays: string, terme: string): number {
  if (!terme) return 0;
  const nom = normaliser(pays);
  if (nom.startsWith(terme)) return 0;
  const autres = (AUTRES_NOMS[pays] ?? []).map(normaliser);
  if (nom.split(' ').some((mot) => mot.startsWith(terme)) || autres.some((a) => a.startsWith(terme))) return 1;
  if (nom.includes(terme) || autres.some((a) => a.includes(terme))) return 2;
  return 3;
}

/** Pays dont le nom correspond exactement à la saisie (accents et majuscules ignorés) */
export function paysExact(groupes: readonly GroupePays[], saisie: string): string | null {
  const terme = normaliser(saisie);
  if (!terme) return null;
  for (const g of groupes) for (const p of g.pays) if (normaliser(p) === terme) return p;
  return null;
}
