import { OffreModel } from '../../models/offre/offre-model';
import { FiltresEspaceCandidat, FiltresOffres, OFFRES_PAR_PAGE } from './filtres-offres';

const offre = (o: Partial<OffreModel>) => ({ titre: '', description: '', entreprise_nom: '', statut: 'en_cours', ...o }) as OffreModel;

describe('FiltresOffres', () => {
  const offres = [
    offre({ id: '1', titre: 'Stage Angular', type: 'stage', pays: 'Guinée', statut: 'expire' }),
    offre({ id: '2', titre: 'Comptable', type: 'emploi', pays: 'Sénégal', mode_travail: 'hybride' }),
    offre({ id: '3', titre: 'Bourse de master', type: 'bourse', pays: 'Maroc', statut: 'en_attente' }),
  ];

  it('masque les offres expirées et met les offres en cours en premier', () => {
    const f = new FiltresOffres();
    expect(f.filtrer(offres).map((o) => Number(o.id))).toEqual([2, 3]);
    f.expirees.set(true);
    expect(f.filtrer(offres).map((o) => Number(o.id))).toEqual([2, 3, 1]);
  });

  it('met les offres « À la une » en tête (lot 3.2)', () => {
    const f = new FiltresOffres();
    const avecUne = [...offres, offre({ id: '4', titre: 'Assistant RH', statut: 'en_attente', a_la_une: true })];
    expect(f.filtrer(avecUne).map((o) => Number(o.id))).toEqual([4, 2, 3]);
  });

  it('filtre par type, pays, mode et mot-clé', () => {
    const f = new FiltresOffres();
    f.type.set('bourse');
    expect(f.filtrer(offres).map((o) => Number(o.id))).toEqual([3]);
    f.reinitialiser();
    f.pays.set('Sénégal');
    expect(f.filtrer(offres).map((o) => Number(o.id))).toEqual([2]);
    f.reinitialiser();
    f.mode.set('hybride');
    expect(f.filtrer(offres).map((o) => Number(o.id))).toEqual([2]);
    f.reinitialiser();
    f.recherche.set('MASTER');
    expect(f.filtrer(offres).map((o) => Number(o.id))).toEqual([3]);
  });

  it('changer un filtre revient aux premières offres', () => {
    const f = new FiltresOffres();
    f.voirPlus();
    expect(f.limite()).toBe(OFFRES_PAR_PAGE * 2);
    f.changer(f.pays, 'Maroc');
    expect(f.limite()).toBe(OFFRES_PAR_PAGE);
    expect(f.actifs()).toBeTrue();
    f.reinitialiser();
    expect(f.actifs()).toBeFalse();
  });

  it('garde un jeu de filtres par compte dans l\'espace candidat', () => {
    const espace = new FiltresEspaceCandidat();
    espace.pour('a@exemple.test').recherche.set('angular');
    expect(espace.pour('a@exemple.test').recherche()).toBe('angular');
    expect(espace.pour('b@exemple.test').recherche()).toBe('');
  });
});
