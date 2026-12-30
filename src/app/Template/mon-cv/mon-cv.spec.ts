import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { MonCv } from './mon-cv';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

const ETAT = { experiences: [], formations: [], langues: [], liens: {}, cv_modele: 'classique', cv_genere_le: null, a_un_cv: false, identite_complete: true };

function creer(etat: Record<string, unknown>) {
  TestBed.configureTestingModule({ imports: [MonCv], providers: FOURNISSEURS_TEST });
  const f = TestBed.createComponent(MonCv);
  f.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http.match((r) => r.url.includes('/plus')).forEach((r) => r.flush({ actif: false }));
  http.expectOne((r) => r.method === 'GET' && r.url === '/api/cv').flush({ ...ETAT, ...etat });
  f.detectChanges();
  return { f, http };
}

describe('Mon CV : photo', () => {
  it('Professionnel avec photo : case décochée par défaut, envoyée à l\'aperçu une fois cochée', () => {
    const { f, http } = creer({ photo_cv: false, a_une_photo: true, photo_possible: true });
    const caseCv = f.nativeElement.querySelector('#photo-cv') as HTMLInputElement;
    expect(caseCv).not.toBeNull();
    expect(caseCv.checked).toBeFalse();
    http.match((r) => r.url === '/api/cv/apercu').forEach((r) => {
      expect(r.request.body.photo_cv).toBeFalse();
      r.flush('<html></html>');
    });

    caseCv.click();
    f.detectChanges();
    expect(f.componentInstance.form.value.photo_cv).toBeTrue();
    expect(f.nativeElement.textContent).toContain('Utiliser ce CV');
  });

  it('pas « Professionnel » : pas de case photo', () => {
    const { f } = creer({ photo_cv: false, a_une_photo: true, photo_possible: false });
    expect(f.nativeElement.querySelector('#photo-cv')).toBeNull();
  });

  it('Professionnel sans photo : lien vers Mon profil', () => {
    const { f } = creer({ photo_cv: false, a_une_photo: false, photo_possible: false, type_profil: 'professionnel' });
    expect(f.nativeElement.querySelector('#photo-cv')).toBeNull();
    expect(f.nativeElement.querySelector('[data-test="photo-cv-ajouter"]')).not.toBeNull();
  });
});
