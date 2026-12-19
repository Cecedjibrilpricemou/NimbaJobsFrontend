import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Offre } from './offre';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Offre', () => {
  let component: Offre;
  let fixture: ComponentFixture<Offre>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Offre],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Offre);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
