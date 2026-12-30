import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { erreurPhoto, PhotoProfil } from './photo-profil';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

function fichier(type: string, taille = 1000, nom = 'photo.jpg'): File {
  return new File([new Uint8Array(taille)], nom, { type });
}

/** Vraie image carrée (canvas) : JPEG de cote × cote pixels */
async function image(largeur: number, hauteur: number): Promise<File> {
  const toile = document.createElement('canvas');
  toile.width = largeur;
  toile.height = hauteur;
  const ctx = toile.getContext('2d')!;
  ctx.fillStyle = '#1e785a';
  ctx.fillRect(0, 0, largeur, hauteur);
  const blob = await new Promise<Blob>((ok) => toile.toBlob((b) => ok(b!), 'image/png'));
  return new File([blob], 'moi.png', { type: 'image/png' });
}

function creer() {
  TestBed.configureTestingModule({ imports: [PhotoProfil], providers: FOURNISSEURS_TEST });
  const f = TestBed.createComponent(PhotoProfil);
  f.componentRef.setInput('typeProfil', 'professionnel');
  f.detectChanges();
  return { f, http: TestBed.inject(HttpTestingController) };
}

describe('Photo du profil', () => {
  it('refuse les mauvais formats et les fichiers trop lourds', () => {
    expect(erreurPhoto(fichier('application/pdf', 100, 'cv.pdf'))).toContain('JPG, PNG ou WebP');
    expect(erreurPhoto(fichier('image/jpeg', 6 * 1024 * 1024))).toContain('5 Mo');
    expect(erreurPhoto(fichier('image/webp'))).toBeNull();
  });

  it('sans photo : invite à en ajouter une', () => {
    const { f, http } = creer();
    http.expectOne('/api/profile/photo').flush(null, { status: 404, statusText: 'Not Found' });
    f.detectChanges();
    expect(f.componentInstance.presente()).toBeFalse();
    expect(f.nativeElement.textContent).toContain('Ajouter une photo');
  });

  it('recadre en carré, envoie un JPEG, puis l\'affiche', async () => {
    const { f, http } = creer();
    http.expectOne('/api/profile/photo').flush(null, { status: 404, statusText: 'Not Found' });
    await f.componentInstance.envoyer(await image(600, 400));
    const req = http.expectOne((r) => r.method === 'POST' && r.url === '/api/profile/photo');
    const envoye = (req.request.body as FormData).get('photo') as File;
    expect(envoye.type).toBe('image/jpeg');
    const bitmap = await createImageBitmap(envoye);
    expect(bitmap.width).toBe(400);
    expect(bitmap.height).toBe(400);
    req.flush({ message: 'Photo enregistrée dans votre profil.', profile: { a_une_photo: true } });
    expect(f.componentInstance.presente()).toBeTrue();
  });

  it('photo trop petite : refusée avant l\'envoi', async () => {
    const { f, http } = creer();
    http.expectOne('/api/profile/photo').flush(null, { status: 404, statusText: 'Not Found' });
    await f.componentInstance.envoyer(await image(150, 150));
    http.expectNone((r) => r.method === 'POST');
    expect(f.componentInstance.erreur()).toContain('200');
  });

  it('retirer la photo', () => {
    const { f, http } = creer();
    http.expectOne('/api/profile/photo').flush(new Blob(['x'], { type: 'image/jpeg' }));
    expect(f.componentInstance.presente()).toBeTrue();
    f.componentInstance.retirer();
    http.expectOne((r) => r.method === 'DELETE' && r.url === '/api/profile/photo').flush({ message: 'Photo retirée de votre profil.' });
    expect(f.componentInstance.presente()).toBeFalse();
  });
});
