import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Parametreentreprise } from './parametreentreprise';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Parametreentreprise', () => {
  let component: Parametreentreprise;
  let fixture: ComponentFixture<Parametreentreprise>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Parametreentreprise],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Parametreentreprise);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
