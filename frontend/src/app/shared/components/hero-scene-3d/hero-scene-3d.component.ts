import {
  Component,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  Input,
  inject,
  NgZone,
  PLATFORM_ID,
  effect,
  signal,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import type * as THREE from 'three';
import { ThemeService } from '../../../core/services/theme.service';

interface ConstellationNode {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

/**
 * Sleek Tech / Geometric Three.js WebGL background scene for the Hero section.
 * Features a faceted wireframe icosahedron, counter-rotating inner crystal core,
 * glowing orbital rings, and an interactive 3D node constellation with dynamic
 * proximity lines. Lazy-loads Three.js to preserve initial bundle performance,
 * reacts live to Light/Dark theme changes, pauses off-screen, and respects
 * prefers-reduced-motion.
 */
@Component({
  selector: 'app-hero-scene-3d',
  standalone: true,
  imports: [CommonModule],
  host: {
    class: 'block absolute inset-0 pointer-events-none overflow-hidden select-none',
    'aria-hidden': 'true',
  },
  template: `
    <div #container class="w-full h-full relative">
      <canvas
        #canvas
        class="w-full h-full block transition-opacity duration-700"
        [class.opacity-0]="!isReady()"
        [class.opacity-100]="isReady()"
      ></canvas>
    </div>
  `,
})
export class HeroScene3dComponent implements AfterViewInit, OnDestroy {
  @ViewChild('container', { static: true }) private containerRef!: ElementRef<HTMLDivElement>;
  @ViewChild('canvas', { static: true }) private canvasRef!: ElementRef<HTMLCanvasElement>;

  /** Optional visual intensity multiplier (0.5 - 1.2) */
  @Input() public intensity = 1;

  /** Optional mode: 'hero' (full sculpture + network) or 'ambient' (lighter network only) */
  @Input() public mode: 'hero' | 'ambient' = 'hero';

  private readonly ngZone = inject(NgZone);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly themeService = inject(ThemeService);

  public readonly isReady = signal<boolean>(false);

  private isDestroyed = false;
  private isVisible = true;
  private isTabVisible = true;
  private prefersReducedMotion = false;
  private rafId: number | null = null;
  private initTimerId: ReturnType<typeof setTimeout> | null = null;

  // Three.js objects
  private threeModule: typeof THREE | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private heroGroup: THREE.Group | null = null;
  private outerWireframe: THREE.LineSegments | null = null;
  private outerShellMesh: THREE.Mesh | null = null;
  private innerCoreMesh: THREE.Mesh | null = null;
  private innerCoreWire: THREE.LineSegments | null = null;
  private ringOne: THREE.Mesh | null = null;
  private ringTwo: THREE.Mesh | null = null;
  private satelliteOne: THREE.Mesh | null = null;
  private satelliteTwo: THREE.Mesh | null = null;
  private pointLightPrimary: THREE.PointLight | null = null;
  private pointLightAccent: THREE.PointLight | null = null;
  private nodePoints: THREE.Points | null = null;
  private nodeLineSegments: THREE.LineSegments | null = null;
  private dustPoints: THREE.Points | null = null;
  private disposables: { dispose: () => void }[] = [];

  // Constellation physics state
  private nodes: ConstellationNode[] = [];
  private nodePositionsArray: Float32Array | null = null;
  private linePositionsArray: Float32Array | null = null;
  private maxLineSegments = 0;

  // Interaction & parallax state
  private pointerTargetX = 0;
  private pointerTargetY = 0;
  private pointerCurrentX = 0;
  private pointerCurrentY = 0;
  private scrollFactor = 0;
  private clockStart = 0;

  // Listeners & observers
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private boundPointerMove?: (e: PointerEvent) => void;
  private boundScroll?: () => void;
  private boundVisibilityChange?: () => void;

  constructor() {
    effect(() => {
      const dark = this.themeService.isDark();
      this.applyThemeColors(dark);
    });
  }

  public ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Skip heavy Three.js WebGL initialization on small mobile viewports or reduced-motion
    // to protect mobile TBT/LCP while keeping the CSS ambient hero glow intact.
    if (
      this.prefersReducedMotion ||
      (typeof window !== 'undefined' && window.innerWidth < 768)
    ) {
      return;
    }

    // Defer WebGL initialization slightly past initial paint so main thread stays responsive
    this.ngZone.runOutsideAngular(() => {
      this.initTimerId = setTimeout(() => {
        this.initTimerId = null;
        if (!this.isDestroyed) {
          void this.initializeWebGL();
        }
      }, 300);
    });
  }

  public ngOnDestroy(): void {
    this.isDestroyed = true;
    if (this.initTimerId !== null) {
      clearTimeout(this.initTimerId);
      this.initTimerId = null;
    }
    this.stopRenderLoop();
    this.detachListeners();
    this.disposeThreeResources();
  }

  private async initializeWebGL(): Promise<void> {
    if (!this.supportsWebGL()) {
      return;
    }

    try {
      const THREE_NS = await import('three');
      if (this.isDestroyed) {
        return;
      }
      this.threeModule = THREE_NS;

      this.ngZone.runOutsideAngular(() => {
        this.buildScene(THREE_NS);
        this.attachListeners();
        this.applyThemeColors(this.themeService.isDark());
        this.clockStart = performance.now();

        if (this.prefersReducedMotion) {
          this.renderFrame(0);
        } else {
          this.startRenderLoop();
        }
      });

      this.isReady.set(true);
    } catch {
      // Gracefully fall back to existing CSS ambient glows if WebGL fails
    }
  }

  private supportsWebGL(): boolean {
    if (
      typeof window === 'undefined' ||
      typeof document === 'undefined' ||
      typeof WebGLRenderingContext === 'undefined'
    ) {
      return false;
    }
    try {
      const testCanvas = document.createElement('canvas');
      const gl =
        testCanvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
        testCanvas.getContext('webgl', { failIfMajorPerformanceCaveat: false });
      return !!gl;
    } catch {
      return false;
    }
  }

  private buildScene(THREE_NS: typeof THREE): void {
    const container = this.containerRef.nativeElement;
    const canvas = this.canvasRef.nativeElement;
    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 300);

    const renderer = new THREE_NS.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x000000, 0);
    this.renderer = renderer;

    const scene = new THREE_NS.Scene();
    this.scene = scene;

    const camera = new THREE_NS.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.set(0, 0, 9.5);
    this.camera = camera;

    // Lighting for subtle metallic geometric facets
    const ambientLight = new THREE_NS.AmbientLight(0xffffff, 0.75);
    scene.add(ambientLight);

    const pointLightPrimary = new THREE_NS.PointLight(0x6366f1, 14, 24);
    pointLightPrimary.position.set(4.5, 3.5, 5.5);
    scene.add(pointLightPrimary);
    this.pointLightPrimary = pointLightPrimary;

    const pointLightAccent = new THREE_NS.PointLight(0xa855f7, 11, 24);
    pointLightAccent.position.set(-4.5, -2.8, 4.5);
    scene.add(pointLightAccent);
    this.pointLightAccent = pointLightAccent;

    // 1. Sleek Geometric Polyhedron Sculpture (Hero mode)
    if (this.mode === 'hero') {
      const heroGroup = new THREE_NS.Group();
      this.positionHeroSculpture(heroGroup, width);
      scene.add(heroGroup);
      this.heroGroup = heroGroup;

      // Outer faceted translucent icosahedron
      const icoGeo = new THREE_NS.IcosahedronGeometry(1.85, 1);
      const shellMat = new THREE_NS.MeshStandardMaterial({
        color: 0x6366f1,
        metalness: 0.35,
        roughness: 0.25,
        transparent: true,
        opacity: 0.08,
        flatShading: true,
      });
      const outerShell = new THREE_NS.Mesh(icoGeo, shellMat);
      heroGroup.add(outerShell);
      this.outerShellMesh = outerShell;

      // Crisp wireframe edges over the icosahedron
      const edgesGeo = new THREE_NS.EdgesGeometry(icoGeo);
      const wireMat = new THREE_NS.LineBasicMaterial({
        color: 0x6366f1,
        transparent: true,
        opacity: 0.38,
      });
      const outerWire = new THREE_NS.LineSegments(edgesGeo, wireMat);
      outerWire.scale.setScalar(1.01);
      heroGroup.add(outerWire);
      this.outerWireframe = outerWire;

      // Inner counter-rotating octahedral crystal core
      const coreGeo = new THREE_NS.OctahedronGeometry(0.92, 0);
      const coreMat = new THREE_NS.MeshStandardMaterial({
        color: 0x8b5cf6,
        emissive: 0x4f46e5,
        emissiveIntensity: 0.35,
        metalness: 0.55,
        roughness: 0.2,
        transparent: true,
        opacity: 0.26,
        flatShading: true,
      });
      const innerCore = new THREE_NS.Mesh(coreGeo, coreMat);
      heroGroup.add(innerCore);
      this.innerCoreMesh = innerCore;

      const coreEdgesGeo = new THREE_NS.EdgesGeometry(coreGeo);
      const coreWireMat = new THREE_NS.LineBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.55,
      });
      const innerCoreWire = new THREE_NS.LineSegments(coreEdgesGeo, coreWireMat);
      innerCoreWire.scale.setScalar(1.02);
      heroGroup.add(innerCoreWire);
      this.innerCoreWire = innerCoreWire;

      // Tilted glowing orbital torus rings
      const ringGeoOne = new THREE_NS.TorusGeometry(2.55, 0.014, 12, 96);
      const ringMatOne = new THREE_NS.MeshBasicMaterial({
        color: 0x6366f1,
        transparent: true,
        opacity: 0.3,
      });
      const ringOne = new THREE_NS.Mesh(ringGeoOne, ringMatOne);
      ringOne.rotation.set(Math.PI * 0.38, Math.PI * 0.14, 0);
      heroGroup.add(ringOne);
      this.ringOne = ringOne;

      const ringGeoTwo = new THREE_NS.TorusGeometry(3.05, 0.011, 12, 96);
      const ringMatTwo = new THREE_NS.MeshBasicMaterial({
        color: 0xec4899,
        transparent: true,
        opacity: 0.22,
      });
      const ringTwo = new THREE_NS.Mesh(ringGeoTwo, ringMatTwo);
      ringTwo.rotation.set(-Math.PI * 0.32, Math.PI * 0.25, 0.4);
      heroGroup.add(ringTwo);
      this.ringTwo = ringTwo;

      // Orbiting glowing satellite nodes
      const satGeo = new THREE_NS.SphereGeometry(0.065, 16, 16);
      const satMatOne = new THREE_NS.MeshBasicMaterial({ color: 0x818cf8 });
      const satOne = new THREE_NS.Mesh(satGeo, satMatOne);
      heroGroup.add(satOne);
      this.satelliteOne = satOne;

      const satMatTwo = new THREE_NS.MeshBasicMaterial({ color: 0xf472b6 });
      const satTwo = new THREE_NS.Mesh(satGeo, satMatTwo);
      heroGroup.add(satTwo);
      this.satelliteTwo = satTwo;

      this.disposables.push(
        icoGeo,
        shellMat,
        edgesGeo,
        wireMat,
        coreGeo,
        coreMat,
        coreEdgesGeo,
        coreWireMat,
        ringGeoOne,
        ringMatOne,
        ringGeoTwo,
        ringMatTwo,
        satGeo,
        satMatOne,
        satMatTwo,
      );
    }

    // 2. Interactive 3D Node Constellation Network
    const nodeCount = width < 768 ? 36 : this.mode === 'hero' ? 62 : 42;
    const spreadX = width < 768 ? 8.5 : 14.5;
    const spreadY = 8.5;
    const spreadZ = 6.0;

    this.nodes = [];
    this.nodePositionsArray = new Float32Array(nodeCount * 3);

    for (let i = 0; i < nodeCount; i++) {
      const node: ConstellationNode = {
        x: (Math.random() - 0.5) * spreadX,
        y: (Math.random() - 0.5) * spreadY,
        z: (Math.random() - 0.5) * spreadZ - 1.5,
        vx: (Math.random() - 0.5) * 0.006,
        vy: (Math.random() - 0.5) * 0.006,
        vz: (Math.random() - 0.5) * 0.004,
      };
      this.nodes.push(node);
      this.nodePositionsArray[i * 3] = node.x;
      this.nodePositionsArray[i * 3 + 1] = node.y;
      this.nodePositionsArray[i * 3 + 2] = node.z;
    }

    const nodeGeometry = new THREE_NS.BufferGeometry();
    nodeGeometry.setAttribute(
      'position',
      new THREE_NS.BufferAttribute(this.nodePositionsArray, 3),
    );

    const spriteTexture = this.createGlowDotTexture(THREE_NS);
    const nodeMaterial = new THREE_NS.PointsMaterial({
      color: 0x6366f1,
      size: 0.16,
      map: spriteTexture ?? undefined,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const nodePoints = new THREE_NS.Points(nodeGeometry, nodeMaterial);
    scene.add(nodePoints);
    this.nodePoints = nodePoints;

    // Pre-allocated dynamic line segment buffer (zero GC per frame)
    this.maxLineSegments = Math.min(nodeCount * 6, 360);
    this.linePositionsArray = new Float32Array(this.maxLineSegments * 2 * 3);
    const lineGeometry = new THREE_NS.BufferGeometry();
    const linePositionAttr = new THREE_NS.BufferAttribute(this.linePositionsArray, 3);
    linePositionAttr.setUsage(THREE_NS.DynamicDrawUsage);
    lineGeometry.setAttribute('position', linePositionAttr);
    lineGeometry.setDrawRange(0, 0);

    const lineMaterial = new THREE_NS.LineBasicMaterial({
      color: 0x818cf8,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const nodeLineSegments = new THREE_NS.LineSegments(lineGeometry, lineMaterial);
    scene.add(nodeLineSegments);
    this.nodeLineSegments = nodeLineSegments;

    // 3. Ambient micro-dust field for depth parallax
    const dustCount = width < 768 ? 55 : 110;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 18;
      dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 12;
      dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 10 - 2;
    }
    const dustGeo = new THREE_NS.BufferGeometry();
    dustGeo.setAttribute('position', new THREE_NS.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE_NS.PointsMaterial({
      color: 0xa855f7,
      size: 0.075,
      map: spriteTexture ?? undefined,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const dustPoints = new THREE_NS.Points(dustGeo, dustMat);
    scene.add(dustPoints);
    this.dustPoints = dustPoints;

    this.disposables.push(
      nodeGeometry,
      nodeMaterial,
      lineGeometry,
      lineMaterial,
      dustGeo,
      dustMat,
    );
    if (spriteTexture) {
      this.disposables.push(spriteTexture);
    }
  }

  private positionHeroSculpture(group: THREE.Group, viewportWidth: number): void {
    if (viewportWidth >= 1024) {
      // Align behind/around the right hero column on desktop
      group.position.set(2.55, 0.15, -0.6);
      group.scale.setScalar(1.0);
    } else if (viewportWidth >= 640) {
      group.position.set(1.2, -0.4, -1.2);
      group.scale.setScalar(0.85);
    } else {
      group.position.set(0, -1.1, -1.8);
      group.scale.setScalar(0.72);
    }
  }

  private createGlowDotTexture(THREE_NS: typeof THREE): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') {
      return null;
    }
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) {
      return null;
    }

    const half = size / 2;
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.32, 'rgba(255, 255, 255, 0.85)');
    gradient.addColorStop(0.7, 'rgba(255, 255, 255, 0.18)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    const texture = new THREE_NS.CanvasTexture(c);
    texture.needsUpdate = true;
    return texture;
  }

  private applyThemeColors(isDark: boolean): void {
    if (!this.threeModule) {
      return;
    }
    const mul = Math.max(0.4, Math.min(1.2, this.intensity));

    if (this.outerShellMesh) {
      const mat = this.outerShellMesh.material as THREE.MeshStandardMaterial;
      mat.color.setHex(isDark ? 0x6366f1 : 0x4f46e5);
      mat.opacity = (isDark ? 0.11 : 0.055) * mul;
    }

    if (this.outerWireframe) {
      const mat = this.outerWireframe.material as THREE.LineBasicMaterial;
      mat.color.setHex(isDark ? 0x818cf8 : 0x4f46e5);
      mat.opacity = (isDark ? 0.42 : 0.24) * mul;
    }

    if (this.innerCoreMesh) {
      const mat = this.innerCoreMesh.material as THREE.MeshStandardMaterial;
      mat.color.setHex(isDark ? 0xa78bfa : 0x6366f1);
      mat.emissive.setHex(isDark ? 0x6366f1 : 0x4f46e5);
      mat.emissiveIntensity = isDark ? 0.45 : 0.18;
      mat.opacity = (isDark ? 0.28 : 0.14) * mul;
    }

    if (this.innerCoreWire) {
      const mat = this.innerCoreWire.material as THREE.LineBasicMaterial;
      mat.color.setHex(isDark ? 0xc084fc : 0x7c3aed);
      mat.opacity = (isDark ? 0.58 : 0.34) * mul;
    }

    if (this.ringOne) {
      const mat = this.ringOne.material as THREE.MeshBasicMaterial;
      mat.color.setHex(isDark ? 0x818cf8 : 0x6366f1);
      mat.opacity = (isDark ? 0.32 : 0.2) * mul;
    }

    if (this.ringTwo) {
      const mat = this.ringTwo.material as THREE.MeshBasicMaterial;
      mat.color.setHex(isDark ? 0xf472b6 : 0xec4899);
      mat.opacity = (isDark ? 0.25 : 0.15) * mul;
    }

    if (this.nodePoints) {
      const mat = this.nodePoints.material as THREE.PointsMaterial;
      mat.color.setHex(isDark ? 0xa5b4fc : 0x4f46e5);
      mat.opacity = (isDark ? 0.78 : 0.48) * mul;
    }

    if (this.nodeLineSegments) {
      const mat = this.nodeLineSegments.material as THREE.LineBasicMaterial;
      mat.color.setHex(isDark ? 0x818cf8 : 0x6366f1);
      mat.opacity = (isDark ? 0.22 : 0.13) * mul;
    }

    if (this.dustPoints) {
      const mat = this.dustPoints.material as THREE.PointsMaterial;
      mat.color.setHex(isDark ? 0xc4b5fd : 0x7c3aed);
      mat.opacity = (isDark ? 0.48 : 0.26) * mul;
    }

    if (this.pointLightPrimary) {
      this.pointLightPrimary.intensity = isDark ? 16 : 10;
    }
    if (this.pointLightAccent) {
      this.pointLightAccent.intensity = isDark ? 13 : 8;
    }

    if (this.prefersReducedMotion && this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private attachListeners(): void {
    const container = this.containerRef.nativeElement;

    this.boundPointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      this.pointerTargetX = (e.clientX / w) * 2 - 1;
      this.pointerTargetY = -((e.clientY / h) * 2 - 1);
    };
    window.addEventListener('pointermove', this.boundPointerMove, { passive: true });

    this.boundScroll = () => {
      const maxScroll = Math.max(window.innerHeight, 600);
      this.scrollFactor = Math.min(1.5, window.scrollY / maxScroll);
    };
    window.addEventListener('scroll', this.boundScroll, { passive: true });

    this.boundVisibilityChange = () => {
      this.isTabVisible = document.visibilityState === 'visible';
      if (this.isTabVisible && this.isVisible && !this.prefersReducedMotion) {
        this.startRenderLoop();
      } else {
        this.stopRenderLoop();
      }
    };
    document.addEventListener('visibilitychange', this.boundVisibilityChange);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          this.isVisible = entry.isIntersecting;
          if (this.isVisible && this.isTabVisible && !this.prefersReducedMotion) {
            this.startRenderLoop();
          } else {
            this.stopRenderLoop();
          }
        },
        { threshold: 0.01 },
      );
      this.intersectionObserver.observe(container);
    }
  }

  private detachListeners(): void {
    if (typeof window !== 'undefined') {
      if (this.boundPointerMove) {
        window.removeEventListener('pointermove', this.boundPointerMove);
      }
      if (this.boundScroll) {
        window.removeEventListener('scroll', this.boundScroll);
      }
    }
    if (typeof document !== 'undefined' && this.boundVisibilityChange) {
      document.removeEventListener('visibilitychange', this.boundVisibilityChange);
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;
  }

  private handleResize(): void {
    if (!this.renderer || !this.camera || !this.containerRef) {
      return;
    }
    const container = this.containerRef.nativeElement;
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);

    if (this.heroGroup) {
      this.positionHeroSculpture(this.heroGroup, width);
    }
    if (this.prefersReducedMotion && this.scene) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private startRenderLoop(): void {
    if (this.rafId !== null || this.isDestroyed || this.prefersReducedMotion) {
      return;
    }

    const animate = (now: number) => {
      if (this.isDestroyed || !this.isVisible || !this.isTabVisible) {
        this.rafId = null;
        return;
      }

      const elapsed = (now - this.clockStart) * 0.001;
      this.renderFrame(elapsed);
      this.rafId = requestAnimationFrame(animate);
    };

    this.rafId = requestAnimationFrame(animate);
  }

  private stopRenderLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private renderFrame(elapsed: number): void {
    if (!this.renderer || !this.scene || !this.camera) {
      return;
    }

    // Smooth pointer lerp
    this.pointerCurrentX += (this.pointerTargetX - this.pointerCurrentX) * 0.045;
    this.pointerCurrentY += (this.pointerTargetY - this.pointerCurrentY) * 0.045;

    // Gentle camera parallax
    this.camera.position.x = this.pointerCurrentX * 0.65;
    this.camera.position.y = this.pointerCurrentY * 0.45 - this.scrollFactor * 0.85;
    this.camera.lookAt(0, -this.scrollFactor * 0.35, 0);

    // Animate central polyhedron sculpture
    if (this.heroGroup) {
      const floatOffset = Math.sin(elapsed * 0.9) * 0.16;
      this.heroGroup.rotation.y = elapsed * 0.18 + this.pointerCurrentX * 0.35;
      this.heroGroup.rotation.x = Math.sin(elapsed * 0.35) * 0.14 - this.pointerCurrentY * 0.25;

      if (this.outerShellMesh && this.outerWireframe) {
        this.outerShellMesh.position.y = floatOffset;
        this.outerWireframe.position.y = floatOffset;
      }

      if (this.innerCoreMesh && this.innerCoreWire) {
        this.innerCoreMesh.rotation.y = -elapsed * 0.55;
        this.innerCoreMesh.rotation.z = elapsed * 0.35;
        this.innerCoreMesh.position.y = floatOffset;
        this.innerCoreWire.rotation.copy(this.innerCoreMesh.rotation);
        this.innerCoreWire.position.y = floatOffset;
      }

      if (this.ringOne) {
        this.ringOne.rotation.z = elapsed * 0.28;
      }
      if (this.ringTwo) {
        this.ringTwo.rotation.z = -elapsed * 0.22;
      }

      if (this.satelliteOne) {
        const a1 = elapsed * 0.7;
        this.satelliteOne.position.set(
          Math.cos(a1) * 2.55,
          Math.sin(a1) * 2.55 * Math.cos(Math.PI * 0.38) + floatOffset * 0.4,
          Math.sin(a1) * 2.55 * Math.sin(Math.PI * 0.38),
        );
      }

      if (this.satelliteTwo) {
        const a2 = -elapsed * 0.52 + 1.8;
        this.satelliteTwo.position.set(
          Math.cos(a2) * 3.05,
          Math.sin(a2) * 3.05 * Math.cos(-Math.PI * 0.32) - floatOffset * 0.3,
          Math.sin(a2) * 3.05 * Math.sin(-Math.PI * 0.32),
        );
      }
    }

    // Update constellation nodes & proximity connections
    if (this.nodePoints && this.nodeLineSegments && this.nodePositionsArray && this.linePositionsArray) {
      const boundX = 7.5;
      const boundY = 4.6;
      const boundZMin = -4.8;
      const boundZMax = 1.6;
      const count = this.nodes.length;

      for (let i = 0; i < count; i++) {
        const n = this.nodes[i];
        n.x += n.vx;
        n.y += n.vy;
        n.z += n.vz;

        if (n.x > boundX || n.x < -boundX) n.vx *= -1;
        if (n.y > boundY || n.y < -boundY) n.vy *= -1;
        if (n.z > boundZMax || n.z < boundZMin) n.vz *= -1;

        this.nodePositionsArray[i * 3] = n.x;
        this.nodePositionsArray[i * 3 + 1] = n.y;
        this.nodePositionsArray[i * 3 + 2] = n.z;
      }

      const nodePosAttr = this.nodePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      nodePosAttr.needsUpdate = true;

      // Build proximity links within threshold distance
      const maxDistSq = 2.65 * 2.65;
      let segmentIdx = 0;

      for (let i = 0; i < count && segmentIdx < this.maxLineSegments; i++) {
        const a = this.nodes[i];
        for (let j = i + 1; j < count && segmentIdx < this.maxLineSegments; j++) {
          const b = this.nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dz = a.z - b.z;
          const distSq = dx * dx + dy * dy + dz * dz;

          if (distSq < maxDistSq) {
            const offset = segmentIdx * 6;
            this.linePositionsArray[offset] = a.x;
            this.linePositionsArray[offset + 1] = a.y;
            this.linePositionsArray[offset + 2] = a.z;
            this.linePositionsArray[offset + 3] = b.x;
            this.linePositionsArray[offset + 4] = b.y;
            this.linePositionsArray[offset + 5] = b.z;
            segmentIdx++;
          }
        }
      }

      const linePosAttr = this.nodeLineSegments.geometry.getAttribute('position') as THREE.BufferAttribute;
      linePosAttr.needsUpdate = true;
      this.nodeLineSegments.geometry.setDrawRange(0, segmentIdx * 2);
    }

    if (this.dustPoints) {
      this.dustPoints.rotation.y = elapsed * 0.025;
      this.dustPoints.rotation.x = Math.sin(elapsed * 0.1) * 0.04;
    }

    this.renderer.render(this.scene, this.camera);
  }

  private disposeThreeResources(): void {
    for (const item of this.disposables) {
      try {
        item.dispose();
      } catch {
        // Ignore disposal errors on partial initialization
      }
    }
    this.disposables = [];

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
  }
}
