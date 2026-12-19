import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Entreprise } from './entreprise';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Entreprise', () => {
  let component: Entreprise;
  let fixture: ComponentFixture<Entreprise>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Entreprise],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Entreprise);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
