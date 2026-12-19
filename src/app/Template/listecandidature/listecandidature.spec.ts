import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Listecandidature } from './listecandidature';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Listecandidature', () => {
  let component: Listecandidature;
  let fixture: ComponentFixture<Listecandidature>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Listecandidature],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Listecandidature);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
