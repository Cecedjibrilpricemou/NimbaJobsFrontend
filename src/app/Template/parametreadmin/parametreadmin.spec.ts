import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Parametreadmin } from './parametreadmin';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Parametreadmin', () => {
  let component: Parametreadmin;
  let fixture: ComponentFixture<Parametreadmin>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Parametreadmin],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Parametreadmin);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
