/**
 * Priorité 2 — types d'offre et listes de référence.
 * La plateforme ne sert plus seulement aux stages : elle met aussi en
 * relation des jeunes diplômés et des professionnels avec des emplois,
 * des alternances et des missions freelance.
 * (Mêmes valeurs que Offre::TYPES côté API.)
 */
export type TypeOffre = 'stage' | 'emploi' | 'alternance' | 'freelance';

export const TYPES_OFFRE: { valeur: TypeOffre; libelle: string; icone: string; badge: string }[] = [
  { valeur: 'stage',      libelle: 'Stage',      icone: 'ri-graduation-cap-line', badge: 'badge-type badge-type-stage' },
  { valeur: 'emploi',     libelle: 'Emploi',     icone: 'ri-briefcase-4-line',    badge: 'badge-type badge-type-emploi' },
  { valeur: 'alternance', libelle: 'Alternance', icone: 'ri-repeat-line',         badge: 'badge-type badge-type-alternance' },
  { valeur: 'freelance',  libelle: 'Freelance',  icone: 'ri-user-star-line',      badge: 'badge-type badge-type-freelance' },
];

export function infoTypeOffre(type?: string | null) {
  return TYPES_OFFRE.find((t) => t.valeur === type) ?? TYPES_OFFRE[0];
}

/** Domaines proposés en suggestion (le champ reste libre). */
export const DOMAINES = [
  'Informatique', 'Télécommunications', 'Finance et comptabilité', 'Banque et assurance',
  'Commerce et vente', 'Marketing et communication', 'Ressources humaines', 'Administration',
  'Logistique et transport', 'Mines et énergie', 'BTP et génie civil', 'Santé',
  'Agriculture', 'Éducation', 'Droit', 'Hôtellerie et restauration',
];

/** Expérience demandée (mêmes valeurs que Offre::EXPERIENCES côté API ; vide = non précisé). */
export type ExperienceOffre = 'debutant' | 'intermediaire' | 'confirme' | 'cadre';

export const EXPERIENCES: { valeur: ExperienceOffre; libelle: string; court: string }[] = [
  { valeur: 'debutant',      libelle: 'Débutant (0 à 2 ans)',  court: 'Débutant accepté' },
  { valeur: 'intermediaire', libelle: '2 à 5 ans',             court: "2 à 5 ans d'expérience" },
  { valeur: 'confirme',      libelle: 'Confirmé (5 à 10 ans)', court: 'Confirmé (5 à 10 ans)' },
  { valeur: 'cadre',         libelle: 'Cadre (10 ans et +)',   court: 'Cadre (10 ans et +)' },
];

export function infoExperience(valeur?: string | null) {
  return EXPERIENCES.find((e) => e.valeur === valeur) ?? null;
}

/** Niveaux requis proposés (le champ reste libre côté API). */
export const NIVEAUX = ['Sans diplôme', 'Bac', 'Bac+2', 'Licence (Bac+3)', 'Master (Bac+5)', 'Doctorat'];

/** Types de profil candidat (mêmes valeurs que Profile::TYPES côté API). */
export const TYPES_PROFIL = [
  { valeur: 'etudiant',      libelle: 'Étudiant',      icone: 'ri-graduation-cap-line', aide: 'Je cherche un stage ou une alternance', badge: 'badge-type badge-type-alternance' },
  { valeur: 'diplome',       libelle: 'Jeune diplômé', icone: 'ri-award-line',          aide: 'Je cherche un premier emploi', badge: 'badge-type badge-type-emploi' },
  { valeur: 'professionnel', libelle: 'Professionnel', icone: 'ri-briefcase-4-line',    aide: 'Je cherche un nouvel emploi ou des missions', badge: 'badge-type badge-type-freelance' },
] as const;

export function libelleTypeProfil(type?: string | null): string {
  return TYPES_PROFIL.find((t) => t.valeur === type)?.libelle ?? 'Étudiant';
}
