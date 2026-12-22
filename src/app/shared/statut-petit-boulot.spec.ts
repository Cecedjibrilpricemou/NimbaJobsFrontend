import { estEnCours, etapesPetitBoulot, infoStatutPetitBoulot } from './statut-candidature';
import { statutReponse } from './petits-boulots/gestion-petits-boulots';

/** Lot A3.3 : suivi d'une réponse à un petit boulot */
describe('Petits boulots : statuts des réponses', () => {
  const etats = (status: string) => etapesPetitBoulot(status).map((e) => e.etat);

  it('frise : envoyée -> consultée -> retenue -> mission terminée', () => {
    expect(etats('en_attente')).toEqual(['actuel', 'avenir', 'avenir', 'avenir']);
    expect(etats('vue')).toEqual(['fait', 'actuel', 'avenir', 'avenir']);
    expect(etats('retenue')).toEqual(['fait', 'fait', 'fait', 'avenir']);
    expect(etats('terminee')).toEqual(['fait', 'fait', 'fait', 'fait']);
  });

  it('frise : refus et annulation en rouge, avec le bon libellé', () => {
    expect(etats('refusee')).toEqual(['fait', 'fait', 'refus', 'avenir']);
    expect(etapesPetitBoulot('refusee')[2].libelle).toBe('Non retenue');
    expect(etats('annulee')).toEqual(['fait', 'fait', 'fait', 'refus']);
    expect(etapesPetitBoulot('annulee')[3].libelle).toBe('Annulée');
  });

  it('libellés : désistement du candidat ou annulation par la personne qui publie', () => {
    expect(infoStatutPetitBoulot('annulee', 'candidat').libelleCandidat).toBe('Désistement');
    expect(infoStatutPetitBoulot('annulee', 'publieur').libelleCandidat).toBe('Participation annulée');
    expect(infoStatutPetitBoulot('retenue').libelleCandidat).toBe('Retenue');
    expect(statutReponse({ status: 'annulee', annulee_par: 'candidat' }).libelle).toBe('Désistement');
    expect(statutReponse({ status: 'vue', annulee_par: null }).libelle).toBe('Lue');
  });

  it('une réponse retenue ou terminée n\'est plus « en cours »', () => {
    expect(estEnCours('vue')).toBeTrue();
    expect(estEnCours('retenue')).toBeFalse();
    expect(estEnCours('terminee')).toBeFalse();
  });
});
