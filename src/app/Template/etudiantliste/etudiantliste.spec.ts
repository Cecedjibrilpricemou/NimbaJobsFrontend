import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Etudiantliste } from './etudiantliste';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Etudiantliste', () => {
  let component: Etudiantliste;
  let fixture: ComponentFixture<Etudiantliste>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Etudiantliste],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Etudiantliste);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
