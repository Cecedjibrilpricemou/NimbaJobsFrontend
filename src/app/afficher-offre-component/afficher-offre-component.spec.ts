import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AfficherOffreComponent } from './afficher-offre-component';
import { FOURNISSEURS_TEST } from '../../testing/fournisseurs-test';

describe('AfficherOffreComponent', () => {
  let component: AfficherOffreComponent;
  let fixture: ComponentFixture<AfficherOffreComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AfficherOffreComponent],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(AfficherOffreComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
