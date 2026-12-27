import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';

import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';
import { Mandats } from './mandats';
import { MandatFiche } from './mandat-fiche';
import { FormulaireMandat } from './formulaire-mandat';
import { ListeCourte } from './liste-courte';
import { TableauCabinetPage } from './tableau-cabinet';
import { badgePresentation, Mandat } from '../../services/cabinet/cabinet-service';

const MANDAT: Mandat = {
  id: 7, numero: 1, reference: 'M-1', client: { id: 3, nom: 'Banque du Golfe' }, poste: 'Chargé de clientèle', nombre_postes: 3,
  lieu: 'Conakry', type_contrat: 'cdi', date_limite: '2027-02-01', conditions: null, statut: 'ouvert', en_retard: false,
  jours_restants: 5, responsable: null, cree_le: '2027-01-15T10:00:00Z', cloture_le: null,
};
const LISTE = { mandats: [MANDAT], clients: [{ id: 3, nom: 'Banque du Golfe' }], equipe: [], statuts: {}, contrats: [] };

describe('Lot C1 — Mandats', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: FOURNISSEURS_TEST }));

  it('liste : charge les mandats en cours et les affiche', () => {
    const fixture = TestBed.createComponent(Mandats);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const req = http.expectOne((r) => r.url.endsWith('/entreprise/me/mandats'));
    expect(req.request.params.get('statut')).toBe('en_cours');
    req.flush(LISTE);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-test="mandat"]').length).toBe(1);
    expect(el.textContent).toContain('M-1 · Chargé de clientèle');
    expect(el.textContent).toContain('3 personnes');
    expect(el.textContent).toContain('5 jours restants');
  });

  it('liste : compte non cabinet, message et lien vers les paramètres', () => {
    const fixture = TestBed.createComponent(Mandats);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/entreprise/me/mandats'))
      .flush({ message: 'Cette page est réservée aux comptes cabinet. Activez le compte cabinet dans les paramètres.', cabinet_requis: true },
        { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('réservée aux comptes cabinet');
    expect(el.querySelector('a[href="/entreprisedashboard/parametre"]')).not.toBeNull();
  });

  it('fiche : boutons de statut selon l\'état', () => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { paramMap: new Map([['id', '7']]) } } });
    const fixture = TestBed.createComponent(MandatFiche);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((r) => r.url.endsWith('/entreprise/me/mandats/7')).flush({ mandat: MANDAT });
    http.expectOne((r) => r.url.endsWith('/entreprise/me/mandats')).flush(LISTE);
    const c = fixture.componentInstance;
    expect(c.actions().map((a) => a.statut)).toEqual(['pourvu', 'suspendu', 'annule']);
    c.mandat.set({ ...MANDAT, statut: 'pourvu' });
    expect(c.actions().map((a) => a.statut)).toEqual(['ouvert']);

    c.changerStatut('ouvert');
    const put = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/entreprise/me/mandats/7'));
    expect(put.request.body).toEqual({ statut: 'ouvert' });
    put.flush({ message: 'Mandat enregistré.', mandat: MANDAT });
    expect(c.mandat()?.statut).toBe('ouvert');
  });

  it('formulaire : client ou nouveau client obligatoire, envoi nettoyé', () => {
    const fixture = TestBed.createComponent(FormulaireMandat);
    const f = fixture.componentInstance;
    let envoye: unknown;
    f.enregistrer.subscribe((s) => (envoye = s));
    f.saisie.poste = '  Comptable ';
    expect(f.valide()).toBeFalse();
    f.clientChoisi = 0;
    expect(f.valide()).toBeFalse();
    f.nouveauClient = ' ONG Santé ';
    expect(f.valide()).toBeTrue();
    f.saisie.nombre_postes = 2.4;
    f.valider();
    expect(envoye).toEqual(jasmine.objectContaining({ poste: 'Comptable', nombre_postes: 2, nouveau_client: 'ONG Santé' }));
    f.clientChoisi = 3;
    f.valider();
    expect(envoye).toEqual(jasmine.objectContaining({ client_id: 3 }));
    expect((envoye as Record<string, unknown>)['nouveau_client']).toBeUndefined();
  });
});

describe('Lot C3 — Liste courte', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: FOURNISSEURS_TEST }));

  it('ajoute la candidature choisie et la retire des candidatures disponibles', () => {
    const f = TestBed.createComponent(ListeCourte);
    f.componentRef.setInput('mandatId', 7);
    f.componentRef.setInput('fiche', {
      mandat: MANDAT, presentations: [], lien_client: { actif: false, expire_le: null },
      candidatures_disponibles: [{ id: 55, candidat: 'Fanta Camara', offre: 'Chargé de clientèle', status: 'vue' }],
    });
    f.detectChanges();
    const c = f.componentInstance;
    expect(c.disponibles().length).toBe(1);
    c.choix = 55;
    c.note = '  Très bon contact  ';
    c.ajouter();
    const req = TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/entreprise/me/mandats/7/presentations'));
    expect(req.request.body).toEqual({ candidature_id: 55, note: 'Très bon contact' });
    req.flush({ message: 'Ajoutée.', presentation: { id: 31, candidature_id: 55, candidat: 'Fanta Camara', offre: null, statut: 'en_attente_accord',
      note_cabinet: 'Très bon contact', accord_le: null, decision_le: null, avis_client: null, cree_le: null } });
    expect(c.presentations().length).toBe(1);
    expect(c.disponibles().length).toBe(0);
    expect(c.choix).toBeNull();
  });

  it('badge selon le statut', () => {
    expect(badgePresentation('retenu')).toContain('badge-acceptee');
    expect(badgePresentation('en_attente_accord')).toContain('badge-attente');
  });
});

describe('Lot C4 — Tableau du cabinet', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: FOURNISSEURS_TEST }));

  it('affiche le refus si le compte n\'est pas un cabinet', () => {
    const f = TestBed.createComponent(TableauCabinetPage);
    f.detectChanges();
    TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/entreprise/me/cabinet/tableau'))
      .flush({ message: 'Cette page est réservée aux comptes cabinet.', cabinet_requis: true }, { status: 403, statusText: 'Forbidden' });
    expect(f.componentInstance.refus()).toContain('réservée aux comptes cabinet');
    expect(f.componentInstance.donnees()).toBeNull();
  });
});
