import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Candidatures } from './candidatures';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('Candidatures', () => {
  let component: Candidatures;
  let fixture: ComponentFixture<Candidatures>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Candidatures],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Candidatures);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
