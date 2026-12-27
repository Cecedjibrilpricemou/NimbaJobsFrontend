import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { Messagesservice } from './messagesservice';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Messagesservice', () => {
  let service: Messagesservice;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: FOURNISSEURS_TEST });
    service = TestBed.inject(Messagesservice);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('envoie les filtres de la boîte (statut, recherche, page)', () => {
    service.liste({ statut: 'archive', q: '  cv ', page: 2 }).subscribe();
    const req = http.expectOne((r) => r.url.endsWith('/messages'));
    expect(req.request.params.get('statut')).toBe('archive');
    expect(req.request.params.get('q')).toBe('cv');
    expect(req.request.params.get('page')).toBe('2');
    req.flush({ data: [], current_page: 2, last_page: 2, total: 0, compteurs: { nouveau: 0, lu: 0, repondu: 0, archive: 0 } });
  });

  it('met à jour la pastille des messages non lus', () => {
    service.chargerNonLus();
    http.expectOne((r) => r.url.endsWith('/messages/non-lus')).flush({ non_lus: 3 });
    expect(service.nonLus()).toBe(3);
  });

  it('envoie la réponse du visiteur avec son lien', () => {
    const jeton = 'a'.repeat(40);
    service.repondreVisiteur(jeton, 'Merci').subscribe();
    const req = http.expectOne((r) => r.url.endsWith(`/public/messages/${jeton}`));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ contenu: 'Merci' });
    req.flush({});
  });
});
