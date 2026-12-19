import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Acceuil } from './acceuil';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Acceuil', () => {
  let component: Acceuil;
  let fixture: ComponentFixture<Acceuil>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Acceuil],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Acceuil);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
