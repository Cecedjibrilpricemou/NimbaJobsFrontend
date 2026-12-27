import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { aucunPrixEntreprise, ParametresService, ParametresSite } from './parametres-service';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('aucunPrixEntreprise (lot tarifs)', () => {
  const p = (v: Partial<ParametresSite>) => v as ParametresSite;

  it('est vrai sans aucun prix de pass ni pack', () => {
    expect(aucunPrixEntreprise(p({}))).toBeTrue();
    expect(aucunPrixEntreprise(p({ prix_pro_6: null, prix_entreprise_12: '', packs_credits: [] }))).toBeTrue();
  });

  it('ne compte pas le Plus candidat comme une formule entreprise', () => {
    expect(aucunPrixEntreprise(p({ prix_plus_3: 15000 }))).toBeTrue();
  });

  it('est faux dès qu\'un pass ou un pack a un prix', () => {
    expect(aucunPrixEntreprise(p({ prix_pro_12: 500000 }))).toBeFalse();
    expect(aucunPrixEntreprise(p({ prix_entreprise_6: 0 }))).toBeFalse();
    expect(aucunPrixEntreprise(p({ packs_credits: [{ credits: 5, prix: 100000 }] }))).toBeFalse();
  });
});

describe('ParametresService.rienEnVente', () => {
  let service: ParametresService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: FOURNISSEURS_TEST });
    service = TestBed.inject(ParametresService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reste faux tant que les paramètres ne sont pas reçus', () => {
    expect(service.rienEnVente()).toBeFalse();
  });

  it('suit les prix reçus de l\'API', async () => {
    const attente = service.charger();
    http.expectOne((r) => r.url.endsWith('/parametres')).flush({ prix_pro_6: null, packs_credits: [] });
    await attente;
    expect(service.rienEnVente()).toBeTrue();

    service.enregistrer({ prix_pro_6: 300000 }).subscribe();
    http.expectOne((r) => r.method === 'PUT').flush({ parametres: { prix_pro_6: 300000, packs_credits: [] } });
    expect(service.rienEnVente()).toBeFalse();
  });
});
