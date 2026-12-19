import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Messagecomponent } from './messagecomponent';
import { FOURNISSEURS_TEST } from '../../testing/fournisseurs-test';

describe('Messagecomponent', () => {
  let component: Messagecomponent;
  let fixture: ComponentFixture<Messagecomponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Messagecomponent],
      providers: FOURNISSEURS_TEST,
    })
    .compileComponents();

    fixture = TestBed.createComponent(Messagecomponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
