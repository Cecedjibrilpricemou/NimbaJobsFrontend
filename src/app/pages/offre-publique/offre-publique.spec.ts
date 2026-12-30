import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { OffrePublique } from './offre-publique';
import { AuthService } from '../../services/Auth/auth-service';
import { OffreModel } from '../../models/offre/offre-model';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

function creer() {
  TestBed.configureTestingModule({
    imports: [OffrePublique],
    providers: [...FOURNISSEURS_TEST, { provide: ActivatedRoute, useValue: { snapshot: { data: {}, paramMap: convertToParamMap({ id: '4' }), queryParamMap: convertToParamMap({}) } } }],
  });
  const c = TestBed.createComponent(OffrePublique).componentInstance;
  c.offre.set({ id: 4, titre: 'Bourse', lien_candidature: 'https://organisme.exemple/postuler' } as unknown as OffreModel);
  return c;
}

function clic() {
  return jasmine.createSpyObj<MouseEvent>('MouseEvent', ['preventDefault']);
}

describe('OffrePublique : postuler sur le site de l\'organisme', () => {
  afterEach(() => localStorage.clear());

  it('un visiteur sans compte voit la fenêtre « Avant de partir » à chaque clic', () => {
    const c = creer();
    for (let i = 0; i < 3; i++) {
      const e = clic();
      c.fenetreCompte.set(false);
      c.clicSite(e);
      expect(e.preventDefault).toHaveBeenCalled();
      expect(c.fenetreCompte()).toBeTrue();
    }
  });

  it('un candidat connecté part directement sur le site', () => {
    const c = creer();
    spyOn(TestBed.inject(AuthService), 'estConnecte').and.returnValue(true);
    const e = clic();
    c.clicSite(e);
    expect(e.preventDefault).not.toHaveBeenCalled();
    expect(c.fenetreCompte()).toBeFalse();
  });
});
