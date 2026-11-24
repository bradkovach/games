import {
  ComponentFixture,
  TestBed,
} from '@angular/core/testing';
import { Acquire } from './acquire';

describe('Acquire', () => {
  let component: Acquire;
  let fixture: ComponentFixture<Acquire>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Acquire],
    }).compileComponents();

    fixture = TestBed.createComponent(Acquire);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
