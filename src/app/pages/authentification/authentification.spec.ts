import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Authentification } from './authentification';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Authentification', () => {
  let component: Authentification;
  let fixture: ComponentFixture<Authentification>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Authentification],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Authentification);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
