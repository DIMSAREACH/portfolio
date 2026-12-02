import {
  Directive,
  ElementRef,
  Input,
  AfterViewInit,
  OnDestroy,
  inject,
  NgZone,
  PLATFORM_ID,
  Renderer2,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

/**
 * Rock-solid, hardware-accelerated 3D perspective tilt and specular spotlight glare directive.
 * - Caches the untransformed bounding box on pointerenter to prevent edge-flicker/wobble.
 * - Smoothly interpolates rotateX, rotateY, and scale via requestAnimationFrame lerp.
 * - Suppresses CSS transform transitions on the host so CSS never fights JS animation frames.
 * - Runs completely outside Angular's NgZone and auto-disables on touch / reduced-motion devices.
 */
@Directive({
  selector: '[appTilt3d]',
  standalone: true,
})
export class Tilt3dDirective implements AfterViewInit, OnDestroy {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly ngZone = inject(NgZone);
  private readonly renderer = inject(Renderer2);
  private readonly platformId = inject(PLATFORM_ID);

  /** Maximum rotation angle in degrees along X and Y axes (kept subtle for stability) */
  @Input() public tiltMaxAngle = 4.5;

  /** CSS 3D perspective depth in pixels */
  @Input() public tiltPerspective = 1200;

  /** Subtle scale lift on hover (smoothly interpolated) */
  @Input() public tiltScale = 1.008;

  /** Enable specular spotlight glare sheen overlay */
  @Input() public tiltGlare = true;

  /** Disable 3D tilt behavior dynamically */
  @Input() public tiltDisabled = false;

  private rafId: number | null = null;
  private isHovering = false;
  private cachedRect: DOMRect | null = null;

  private targetRotateX = 0;
  private targetRotateY = 0;
  private targetScale = 1;
  private currentRotateX = 0;
  private currentRotateY = 0;
  private currentScale = 1;
  private glareX = 50;
  private glareY = 50;

  private boundPointerEnter?: () => void;
  private boundPointerMove?: (e: PointerEvent) => void;
  private boundPointerLeave?: () => void;
  private boundScroll?: () => void;

  public ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId) || this.tiltDisabled) {
      return;
    }

    if (this.shouldDisableMotion()) {
      return;
    }

    const host = this.el.nativeElement;
    this.renderer.addClass(host, 'tilt-3d-host');
    if (this.tiltGlare) {
      this.renderer.addClass(host, 'tilt-3d-glare');
    }

    this.ngZone.runOutsideAngular(() => {
      this.boundPointerEnter = () => this.onPointerEnter();
      this.boundPointerMove = (event: PointerEvent) => this.onPointerMove(event);
      this.boundPointerLeave = () => this.onPointerLeave();
      this.boundScroll = () => {
        // Invalidate cached bounding box on scroll so coordinates stay accurate
        this.cachedRect = null;
      };

      host.addEventListener('pointerenter', this.boundPointerEnter, { passive: true });
      host.addEventListener('pointermove', this.boundPointerMove, { passive: true });
      host.addEventListener('pointerleave', this.boundPointerLeave, { passive: true });
      host.addEventListener('pointercancel', this.boundPointerLeave, { passive: true });
      window.addEventListener('scroll', this.boundScroll, { passive: true });
    });
  }

  public ngOnDestroy(): void {
    this.cancelAnimation();
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const host = this.el.nativeElement;
    if (this.boundPointerEnter) {
      host.removeEventListener('pointerenter', this.boundPointerEnter);
    }
    if (this.boundPointerMove) {
      host.removeEventListener('pointermove', this.boundPointerMove);
    }
    if (this.boundPointerLeave) {
      host.removeEventListener('pointerleave', this.boundPointerLeave);
      host.removeEventListener('pointercancel', this.boundPointerLeave);
    }
    if (this.boundScroll) {
      window.removeEventListener('scroll', this.boundScroll);
    }
  }

  private shouldDisableMotion(): boolean {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return false;
    }
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
    return reducedMotion || coarsePointer;
  }

  private onPointerEnter(): void {
    if (this.tiltDisabled) {
      return;
    }
    const host = this.el.nativeElement;
    this.isHovering = true;
    // Snapshot stable bounding box before rotation shifts projected edges
    this.cachedRect = host.getBoundingClientRect();
    this.targetScale = this.tiltScale;
    host.style.willChange = 'transform';
    host.style.setProperty('--tilt-glare-opacity', this.tiltGlare ? '1' : '0');
    this.startLoop();
  }

  private onPointerMove(event: PointerEvent): void {
    if (this.tiltDisabled || !this.isHovering) {
      return;
    }

    const rect = this.cachedRect ?? this.el.nativeElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }

    const relX = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));

    // Normalized [-0.5, 0.5] with soft edge dampening so edges never jitter
    const normX = relX - 0.5;
    const normY = relY - 0.5;

    this.targetRotateX = -normY * 2 * this.tiltMaxAngle;
    this.targetRotateY = normX * 2 * this.tiltMaxAngle;
    this.targetScale = this.tiltScale;
    this.glareX = relX * 100;
    this.glareY = relY * 100;

    this.startLoop();
  }

  private onPointerLeave(): void {
    this.isHovering = false;
    this.cachedRect = null;
    this.targetRotateX = 0;
    this.targetRotateY = 0;
    this.targetScale = 1;
    this.el.nativeElement.style.setProperty('--tilt-glare-opacity', '0');
    this.startLoop();
  }

  private startLoop(): void {
    if (this.rafId !== null) {
      return;
    }

    const step = () => {
      // Smooth exponential damping for silky, zero-jitter response
      const lerp = this.isHovering ? 0.11 : 0.09;
      this.currentRotateX += (this.targetRotateX - this.currentRotateX) * lerp;
      this.currentRotateY += (this.targetRotateY - this.currentRotateY) * lerp;
      this.currentScale += (this.targetScale - this.currentScale) * lerp;

      const host = this.el.nativeElement;
      host.style.transform = `perspective(${this.tiltPerspective}px) rotateX(${this.currentRotateX.toFixed(3)}deg) rotateY(${this.currentRotateY.toFixed(3)}deg) scale3d(${this.currentScale.toFixed(4)}, ${this.currentScale.toFixed(4)}, 1)`;

      if (this.tiltGlare) {
        host.style.setProperty('--tilt-glare-x', `${this.glareX.toFixed(1)}%`);
        host.style.setProperty('--tilt-glare-y', `${this.glareY.toFixed(1)}%`);
      }

      const settled =
        !this.isHovering &&
        Math.abs(this.currentRotateX) < 0.02 &&
        Math.abs(this.currentRotateY) < 0.02 &&
        Math.abs(this.currentScale - 1) < 0.0005;

      if (settled) {
        this.currentRotateX = 0;
        this.currentRotateY = 0;
        this.currentScale = 1;
        host.style.transform = '';
        host.style.willChange = '';
        this.rafId = null;
        return;
      }

      this.rafId = requestAnimationFrame(step);
    };

    this.rafId = requestAnimationFrame(step);
  }

  private cancelAnimation(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
