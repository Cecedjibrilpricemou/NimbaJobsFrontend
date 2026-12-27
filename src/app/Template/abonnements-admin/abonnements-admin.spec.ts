import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';

import { AbonnementsAdmin } from './abonnements-admin';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

/** Lot tarifs : la même page sert « Abonnements » (onglets) et « Tarifs » (page à part). */
describe('AbonnementsAdmin', () => {
  function creer(page?: string) {
    TestBed.configureTestingModule({
      imports: [AbonnementsAdmin],
      providers: [...FOURNISSEURS_TEST, { provide: ActivatedRoute, useValue: { snapshot: { data: page ? { page } : {} } } }],
    });
    const fixture = TestBed.createComponent(AbonnementsAdmin);
    fixture.detectChanges();
    return { fixture, http: TestBed.inject(HttpTestingController), el: fixture.nativeElement as HTMLElement };
  }

  it('page Abonnements : onglets sans « Tarifs », liste des demandes chargée', () => {
    const { el, http } = creer();
    const onglets = Array.from(el.querySelectorAll('[role="tab"]')).map((b) => b.textContent?.trim() ?? '');
    expect(onglets.length).toBe(4);
    expect(onglets.some((t) => t.startsWith('Tarifs'))).toBeFalse();
    http.expectOne((r) => r.url.includes('abonnements'));
  });

  it('page Tarifs : titre Tarifs, pas d\'onglets, formulaire des prix ouvert', () => {
    const { el, fixture, http } = creer('tarifs');
    http.expectNone((r) => r.url.includes('abonnements'));
    expect(fixture.componentInstance.onglet()).toBe('tarifs');
    expect(el.querySelector('h2')?.textContent).toContain('Tarifs');
    expect(el.querySelectorAll('[role="tab"]').length).toBe(0);
    expect(el.querySelector('#prix_pro_6')).not.toBeNull();
  });
});
