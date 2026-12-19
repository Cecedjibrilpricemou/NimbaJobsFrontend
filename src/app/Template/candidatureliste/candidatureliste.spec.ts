import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Candidatureliste } from './candidatureliste';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Candidatureliste', () => {
  let component: Candidatureliste;
  let fixture: ComponentFixture<Candidatureliste>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Candidatureliste],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Candidatureliste);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
