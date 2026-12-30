import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';

import { BoutonGoogle, ERREURS_GOOGLE, memoriserRetourGoogle, reprendreRetourGoogle, urlGoogle } from './google';
import { Authentification } from '../../pages/authentification/authentification';
import { Etudiant } from '../../pages/etudiant/etudiant';
import { Entreprise } from '../../pages/entreprise/entreprise';
import { MesDonnees } from '../mes-donnees/mes-donnees';
import { AuthService } from '../../services/Auth/auth-service';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

function route(espace: string, params: Record<string, string>) {
  return { provide: ActivatedRoute, useValue: { snapshot: { data: { espace }, queryParamMap: convertToParamMap(params), paramMap: convertToParamMap({}) } } };
}

const JETON = { access_token: 'jeton', token_type: 'bearer', expires_in: 3600, role: 'etudiant', email: 'awa@exemple.com', droits: null, cgu_a_accepter: false };

describe('Connexion avec Google', () => {
  afterEach(() => { sessionStorage.clear(); localStorage.clear(); });

  it('part vers l\'API avec l\'espace et l\'offre, jamais pour le back-office', () => {
    expect(urlGoogle('candidat')).toBe('/api/auth/google/redirection?espace=candidat');
    expect(urlGoogle('pro', 42)).toBe('/api/auth/google/redirection?espace=pro&offre=42');
    TestBed.configureTestingModule({ imports: [BoutonGoogle], providers: FOURNISSEURS_TEST });
    const f = TestBed.createComponent(BoutonGoogle);
    f.componentRef.setInput('espace', 'candidat');
    f.detectChanges();
    const lien = f.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(lien.getAttribute('href')).toBe('/api/auth/google/redirection?espace=candidat');
    expect(lien.textContent).toContain('Continuer avec Google');
  });

  it('garde seulement une page de retour interne', () => {
    memoriserRetourGoogle('/offres/12/postuler');
    expect(reprendreRetourGoogle()).toBe('/offres/12/postuler');
    expect(reprendreRetourGoogle()).toBeNull();
    memoriserRetourGoogle('https://ailleurs.exemple');
    expect(reprendreRetourGoogle()).toBeNull();
  });

  it('échange le code du retour contre la session puis ouvre la page gardée', () => {
    memoriserRetourGoogle('/offres/12/postuler');
    TestBed.configureTestingModule({ imports: [Authentification], providers: [...FOURNISSEURS_TEST, route('candidat', { google: 'CODE' })] });
    const router = TestBed.inject(Router);
    const aller = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    const f = TestBed.createComponent(Authentification);
    f.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const req = http.expectOne('/api/auth/google/connexion');
    expect(req.request.body).toEqual({ code: 'CODE', espace: 'candidat' });
    req.flush(JETON);
    expect(TestBed.inject(AuthService).estAuthentifie()).toBeTrue();
    expect(aller).toHaveBeenCalledWith('/offres/12/postuler');
  });

  it('affiche l\'erreur du retour et le bouton seulement hors back-office', () => {
    TestBed.configureTestingModule({ imports: [Authentification], providers: [...FOURNISSEURS_TEST, route('pro', { google_erreur: 'email_non_verifie' })] });
    const f = TestBed.createComponent(Authentification);
    f.detectChanges();
    expect(f.componentInstance.erreur()).toBe(ERREURS_GOOGLE['email_non_verifie']);
    expect(f.nativeElement.querySelector('app-bouton-google')).not.toBeNull();
  });

  it('pas de bouton Google sur la connexion du back-office', () => {
    TestBed.configureTestingModule({ imports: [Authentification], providers: [...FOURNISSEURS_TEST, route('admin', {})] });
    const f = TestBed.createComponent(Authentification);
    f.detectChanges();
    expect(f.nativeElement.querySelector('app-bouton-google')).toBeNull();
  });

  it('entreprise pas encore validée : informée, sans session', () => {
    TestBed.configureTestingModule({ imports: [Authentification], providers: [...FOURNISSEURS_TEST, route('pro', { google: 'CODE' })] });
    const f = TestBed.createComponent(Authentification);
    f.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/auth/google/connexion')
      .flush({ verification_entreprise: true, statut_entreprise: 'en_cours', message: 'Dossier transmis.' });
    expect(f.componentInstance.info()).toBe('Dossier transmis.');
  });

  it('inscription candidat : email de Google, pas de mot de passe, session ouverte', () => {
    TestBed.configureTestingModule({ imports: [Etudiant], providers: [...FOURNISSEURS_TEST, route('candidat', { google_inscription: 'INS' })] });
    const router = TestBed.inject(Router);
    const aller = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    const f = TestBed.createComponent(Etudiant);
    f.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/auth/google/inscription/INS').flush({ email: 'awa@exemple.com', prenom: 'Awa', nom: 'Diallo', espace: 'candidat', offre: null });
    f.detectChanges();
    const c = f.componentInstance;
    expect(c.google()?.email).toBe('awa@exemple.com');
    expect(c.formulaire.controls.prenom.value).toBe('Awa');
    expect(c.formulaire.controls.password.disabled).toBeTrue();
    expect(c.formulaire.controls.email.disabled).toBeTrue();
    expect(f.nativeElement.querySelector('#userpassword')).toBeNull();

    c.formulaire.patchValue({ sexe: 'F', jour: '3', mois: '4', annee_naissance: '2000', pays: 'GN', telephone: '+224 620000000',
      etablissement: 'UGANC', faculte: 'Sciences', filiere: 'Info', niveau_etude: 'Licence 3', cgu: true });
    c.etape.set(2);
    c.onsubmit();
    const req = http.expectOne('/api/register/etudiant');
    expect(req.request.body.google_inscription).toBe('INS');
    expect(req.request.body.password).toBeUndefined();
    req.flush(JETON, { status: 201, statusText: 'Created' });
    expect(aller).toHaveBeenCalledWith('/dashboardetudiant');
  });

  it('inscription entreprise : email et responsable pré-remplis, pas de mot de passe', () => {
    TestBed.configureTestingModule({ imports: [Entreprise], providers: [...FOURNISSEURS_TEST, route('pro', { google_inscription: 'ENT' })] });
    const f = TestBed.createComponent(Entreprise);
    f.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/auth/google/inscription/ENT')
      .flush({ email: 'contact@atelier.example', prenom: 'Awa', nom: 'Diallo', espace: 'pro', offre: null });
    const c = f.componentInstance;
    expect(c.formulaire.controls.acces.controls.email.value).toBe('contact@atelier.example');
    expect(c.formulaire.controls.acces.controls.password.disabled).toBeTrue();
    expect(c.formulaire.controls.responsable.controls.resp_prenom.value).toBe('Awa');
  });

  it('code d\'inscription expiré : retour à la connexion', () => {
    TestBed.configureTestingModule({ imports: [Etudiant], providers: [...FOURNISSEURS_TEST, route('candidat', { google_inscription: 'VIEUX' })] });
    const router = TestBed.inject(Router);
    const aller = spyOn(router, 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(Etudiant);
    f.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/auth/google/inscription/VIEUX')
      .flush({ error: 'expiré', recommencer: true }, { status: 410, statusText: 'Gone' });
    expect(aller).toHaveBeenCalledWith(['/connexion'], { queryParams: { google_erreur: 'expire' } });
  });

  it('Mes données : compte Google relié, détacher et supprimer en recopiant son email', () => {
    TestBed.configureTestingModule({ imports: [MesDonnees], providers: FOURNISSEURS_TEST });
    const f = TestBed.createComponent(MesDonnees);
    f.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/me').flush({ email: 'awa@exemple.com', role: 'etudiant', google_relie: true, mot_de_passe_choisi: false });
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Compte Google relié');
    // Sans mot de passe choisi : pas de bouton « Détacher », un lien pour en choisir un
    expect(f.nativeElement.querySelector('[data-test="detacher-google"]')).toBeNull();

    const c = f.componentInstance;
    c.ouvrirSuppression();
    c.motDePasse.set('awa@exemple.com');
    c.supprimer();
    const req = http.expectOne((r) => r.method === 'DELETE' && r.url === '/api/compte');
    expect(req.request.body).toEqual({ confirmation: 'awa@exemple.com' });
  });

  it('Mes données : détacher Google quand un mot de passe est choisi', () => {
    TestBed.configureTestingModule({ imports: [MesDonnees], providers: FOURNISSEURS_TEST });
    const f = TestBed.createComponent(MesDonnees);
    f.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/me').flush({ email: 'awa@exemple.com', role: 'etudiant', google_relie: true, mot_de_passe_choisi: true });
    f.detectChanges();
    (f.nativeElement.querySelector('[data-test="detacher-google"]') as HTMLButtonElement).click();
    http.expectOne((r) => r.method === 'DELETE' && r.url === '/api/compte/google').flush({ message: 'Détaché.' });
    f.detectChanges();
    expect(f.componentInstance.compte()?.google_relie).toBeFalse();
  });
});
