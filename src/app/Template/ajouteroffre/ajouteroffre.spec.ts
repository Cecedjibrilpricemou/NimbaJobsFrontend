import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Ajouteroffre } from './ajouteroffre';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Ajouteroffre', () => {
  let component: Ajouteroffre;
  let fixture: ComponentFixture<Ajouteroffre>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Ajouteroffre],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Ajouteroffre);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
