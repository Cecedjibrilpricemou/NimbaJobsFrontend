import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TableauEtudiant } from './tableau-etudiant';
import { FOURNISSEURS_TEST } from '../../../testing/fournisseurs-test';

describe('TableauEtudiant', () => {
  let component: TableauEtudiant;
  let fixture: ComponentFixture<TableauEtudiant>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TableauEtudiant],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(TableauEtudiant);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
