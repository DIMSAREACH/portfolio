import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Tilt3dDirective } from './tilt-3d.directive';

@Component({
  standalone: true,
  imports: [Tilt3dDirective],
  template: `
    <div id="tilt-box" appTilt3d [tiltMaxAngle]="8" [tiltGlare]="true">Card</div>
    <div id="tilt-disabled" appTilt3d [tiltDisabled]="true">Disabled</div>
  `,
})
class TestHostComponent {}

describe('Tilt3dDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
  });

  it('should add 3D tilt and glare classes to enabled host elements', () => {
    const el = fixture.nativeElement.querySelector('#tilt-box') as HTMLElement;
    expect(el.classList.contains('tilt-3d-host')).toBe(true);
    expect(el.classList.contains('tilt-3d-glare')).toBe(true);
  });

  it('should not attach tilt classes when tiltDisabled is true', () => {
    const el = fixture.nativeElement.querySelector('#tilt-disabled') as HTMLElement;
    expect(el.classList.contains('tilt-3d-host')).toBe(false);
    expect(el.classList.contains('tilt-3d-glare')).toBe(false);
  });

  it('should update glare opacity on pointerenter and reset on pointerleave', () => {
    const el = fixture.nativeElement.querySelector('#tilt-box') as HTMLElement;
    el.dispatchEvent(new Event('pointerenter'));
    expect(el.style.getPropertyValue('--tilt-glare-opacity')).toBe('1');

    el.dispatchEvent(new Event('pointerleave'));
    expect(el.style.getPropertyValue('--tilt-glare-opacity')).toBe('0');
  });
});
