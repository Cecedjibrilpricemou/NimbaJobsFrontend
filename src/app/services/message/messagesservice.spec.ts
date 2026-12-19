import { TestBed } from '@angular/core/testing';

import { Messagesservice } from './messagesservice';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Messagesservice', () => {
  let service: Messagesservice;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: FOURNISSEURS_TEST,
    });
    service = TestBed.inject(Messagesservice);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
