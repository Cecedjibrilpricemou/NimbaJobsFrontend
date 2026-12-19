import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EtudiantDashboard } from './etudiant-dashboard';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('EtudiantDashboard', () => {
  let component: EtudiantDashboard;
  let fixture: ComponentFixture<EtudiantDashboard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EtudiantDashboard],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(EtudiantDashboard);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
