import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Dashboardadmin } from './dashboardadmin';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Dashboardadmin', () => {
  let component: Dashboardadmin;
  let fixture: ComponentFixture<Dashboardadmin>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Dashboardadmin],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Dashboardadmin);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
