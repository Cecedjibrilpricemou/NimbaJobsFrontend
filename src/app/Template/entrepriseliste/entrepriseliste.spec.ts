import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Entrepriseliste } from './entrepriseliste';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Entrepriseliste', () => {
  let component: Entrepriseliste;
  let fixture: ComponentFixture<Entrepriseliste>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Entrepriseliste],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Entrepriseliste);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
