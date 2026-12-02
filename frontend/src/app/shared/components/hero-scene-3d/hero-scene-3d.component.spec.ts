import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HeroScene3dComponent } from './hero-scene-3d.component';

describe('HeroScene3dComponent', () => {
  let component: HeroScene3dComponent;
  let fixture: ComponentFixture<HeroScene3dComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HeroScene3dComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(HeroScene3dComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and render a canvas element without throwing when WebGL is unavailable', () => {
    expect(component).toBeTruthy();
    const canvas = fixture.nativeElement.querySelector('canvas') as HTMLCanvasElement | null;
    expect(canvas).toBeTruthy();
  });

  it('should mark host element aria-hidden for decorative 3D background accessibility', () => {
    expect(fixture.nativeElement.getAttribute('aria-hidden')).toBe('true');
  });

  it('should clean up safely on destroy', () => {
    expect(() => fixture.destroy()).not.toThrow();
  });
});
