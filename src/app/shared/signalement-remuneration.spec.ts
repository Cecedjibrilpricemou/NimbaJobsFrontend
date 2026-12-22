import { remunerationOffre } from './lieu-offre';
import { infoModeration, MOTIFS_SIGNALEMENT, REGLE_OR } from './signalement';

/** Lot Confiance : la rémunération s'affiche toujours clairement aux candidats. */
describe('remunerationOffre', () => {
  // Espaces fines insécables possibles selon le navigateur : on les remplace par des espaces simples
  const texte = (o: Parameters<typeof remunerationOffre>[0]) => remunerationOffre(o).replace(/\s/g, ' ');

  it('affiche une fourchette avec la devise et la période', () => {
    expect(texte({ type: 'emploi', remuneration: 'montant', salaire: 2500000, salaire_max: '3500000.00', devise: 'GNF', salaire_periode: 'mois' }))
      .toBe('2 500 000 à 3 500 000 GNF par mois');
  });

  it('affiche un montant seul quand il n\'y a pas de fourchette', () => {
    expect(texte({ type: 'freelance', remuneration: 'montant', salaire: 500000, salaire_max: null, devise: 'GNF', salaire_periode: 'mission' }))
      .toBe('500 000 GNF par mission');
  });

  it('petit boulot : par heure, par jour ou pour la mission (lot A3.2)', () => {
    expect(texte({ type: 'petit_boulot', remuneration: 'montant', salaire: '15000.00', devise: 'GNF', salaire_periode: 'heure' })).toBe('15 000 GNF par heure');
    expect(texte({ type: 'petit_boulot', remuneration: 'montant', salaire: 100000, devise: 'GNF', salaire_periode: 'mission' })).toBe('100 000 GNF pour la mission');
  });

  it('affiche « À négocier » et « Non rémunéré »', () => {
    expect(remunerationOffre({ type: 'emploi', remuneration: 'a_negocier' })).toBe('À négocier');
    expect(remunerationOffre({ type: 'stage', remuneration: 'non_remunere' })).toBe('Non rémunéré');
  });

  it('affiche « Non précisé » pour une ancienne offre sans salaire', () => {
    expect(remunerationOffre({ type: 'stage', remuneration: null, salaire: null })).toBe('Non précisé');
  });

  it('n\'affiche rien pour une bourse', () => {
    expect(remunerationOffre({ type: 'bourse', remuneration: 'montant', salaire: 100 })).toBe('');
  });

  it('traduit les textes avec la fonction fournie', () => {
    const t = (x: string) => (x === 'À négocier' ? 'Negotiable' : x);
    expect(remunerationOffre({ type: 'emploi', remuneration: 'a_negocier' }, t)).toBe('Negotiable');
  });
});

describe('signalement', () => {
  it('propose les cinq motifs de l\'API', () => {
    expect(MOTIFS_SIGNALEMENT.map((m) => m.valeur)).toEqual(['demande_argent', 'fausse_entreprise', 'offre_trompeuse', 'contenu_choquant', 'autre']);
  });

  it('affiche l\'état de modération seulement quand l\'offre n\'est pas en ligne', () => {
    expect(infoModeration('publiee')).toBeNull();
    expect(infoModeration(undefined)).toBeNull();
    expect(infoModeration('en_verification')?.libelle).toBe('En vérification');
    expect(infoModeration('retiree')?.libelle).toBe('Retirée par l\'équipe');
  });

  it('la règle d\'or reprend le nom de la plateforme', () => {
    expect(REGLE_OR).toContain('{plateforme}');
    expect(REGLE_OR).toContain('on ne paie jamais pour postuler');
  });
});
