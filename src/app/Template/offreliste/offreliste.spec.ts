import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Offreliste } from './offreliste';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Offreliste', () => {
  let component: Offreliste;
  let fixture: ComponentFixture<Offreliste>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Offreliste],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Offreliste);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
