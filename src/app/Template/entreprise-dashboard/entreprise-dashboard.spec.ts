import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EntrepriseDashboard } from './entreprise-dashboard';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('EntrepriseDashboard', () => {
  let component: EntrepriseDashboard;
  let fixture: ComponentFixture<EntrepriseDashboard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EntrepriseDashboard],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(EntrepriseDashboard);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
