import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Admin } from './admin';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Admin', () => {
  let component: Admin;
  let fixture: ComponentFixture<Admin>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Admin],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Admin);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
