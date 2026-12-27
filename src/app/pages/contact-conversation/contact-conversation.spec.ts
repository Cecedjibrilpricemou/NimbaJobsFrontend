import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { ContactConversationPage } from './contact-conversation';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

function creer(jeton: string) {
  TestBed.configureTestingModule({
    imports: [ContactConversationPage],
    providers: [...FOURNISSEURS_TEST, { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ jeton }) } } }],
  });
  const fixture = TestBed.createComponent(ContactConversationPage);
  fixture.detectChanges();
  return fixture;
}

describe('ContactConversationPage', () => {
  it('refuse un lien mal formé sans appeler l\'API', () => {
    const fixture = creer('trop-court');
    TestBed.inject(HttpTestingController).expectNone(() => true);
    expect(fixture.componentInstance.invalide()).toBeTrue();
  });

  it('affiche la conversation puis la réponse envoyée', () => {
    const jeton = 'b'.repeat(40);
    const fixture = creer(jeton);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((r) => r.url.endsWith(`/public/messages/${jeton}`)).flush({
      nom: 'Awa', sujet: 'Mon CV', message: 'Bonjour', created_at: '2026-12-27T10:00:00Z', expire_le: '2027-01-26T10:00:00Z',
      reponses: [{ auteur: 'equipe', contenu: 'Votre CV doit faire moins de 2 Mo.', created_at: '2026-12-27T11:00:00Z' }],
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('moins de 2 Mo');

    fixture.componentInstance.contenu.set('Merci !');
    fixture.componentInstance.envoyer();
    http.expectOne((r) => r.method === 'POST').flush({
      nom: 'Awa', sujet: 'Mon CV', message: 'Bonjour', created_at: '2026-12-27T10:00:00Z', expire_le: '2027-01-26T10:00:00Z',
      reponses: [{ auteur: 'equipe', contenu: 'Votre CV doit faire moins de 2 Mo.', created_at: '2026-12-27T11:00:00Z' },
                 { auteur: 'visiteur', contenu: 'Merci !', created_at: '2026-12-27T12:00:00Z' }],
      message_retour: 'ok',
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.envoye()).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Merci !');
    http.verify();
  });
});
