import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Etudiant } from './etudiant';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Etudiant', () => {
  let component: Etudiant;
  let fixture: ComponentFixture<Etudiant>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Etudiant],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Etudiant);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
