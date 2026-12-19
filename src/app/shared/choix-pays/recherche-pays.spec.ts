import { PAYS_DU_MONDE } from '../pays-du-monde';
import { chercherPays, normaliser, paysExact } from './recherche-pays';

const noms = (saisie: string) => chercherPays(PAYS_DU_MONDE, saisie).flatMap((g) => g.options.map((o) => o.pays));

describe('Recherche de pays', () => {
  it('liste 195 pays sur cinq continents, sans doublon', () => {
    const tous = PAYS_DU_MONDE.flatMap((g) => g.pays);
    expect(PAYS_DU_MONDE.map((g) => g.continent)).toEqual(['Afrique', 'Europe', 'Amériques', 'Asie', 'Océanie']);
    expect(tous.length).toBe(195);
    expect(new Set(tous).size).toBe(195);
  });

  it('ignore les accents, les majuscules et la ponctuation', () => {
    expect(normaliser("Côte d'Ivoire")).toBe('cote d ivoire');
    expect(noms('cote')).toContain("Côte d'Ivoire");
    expect(noms('ETATS')).toEqual(['États-Unis']);
    expect(noms('can')[0]).toBe('Canada');
  });

  it('trouve les autres noms courants', () => {
    expect(noms('usa')).toContain('États-Unis');
    expect(noms('rdc')).toEqual(['RD Congo']);
    expect(noms('germany')).toEqual(['Allemagne']);
  });

  it('met les noms qui commencent par la saisie en premier', () => {
    const resultats = noms('gui');
    expect(resultats.slice(0, 3)).toEqual(['Guinée', 'Guinée équatoriale', 'Guinée-Bissau']);
    expect(resultats).toContain('Papouasie-Nouvelle-Guinée');
  });

  it('numérote les options dans l\'ordre affiché et reconnaît un nom complet', () => {
    const options = chercherPays(PAYS_DU_MONDE, 'ma').flatMap((g) => g.options.map((o) => o.index));
    expect(options).toEqual(options.map((_, i) => i));
    expect(paysExact(PAYS_DU_MONDE, 'senegal')).toBe('Sénégal');
    expect(paysExact(PAYS_DU_MONDE, 'sene')).toBeNull();
  });
});
