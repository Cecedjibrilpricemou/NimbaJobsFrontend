import { TestBed } from '@angular/core/testing';

import { Entrepriseservice } from './entrepriseservice';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Entrepriseservice', () => {
  let service: Entrepriseservice;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: FOURNISSEURS_TEST,
    });
    service = TestBed.inject(Entrepriseservice);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
