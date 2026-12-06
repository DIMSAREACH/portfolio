import {
  Component,
  ElementRef,
  ViewChild,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  SimpleChanges,
  AfterViewInit,
  OnDestroy,
  inject,
  NgZone,
  PLATFORM_ID,
  signal,
  effect,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import type * as THREE from 'three';
import { Skill } from '../../../core/models';
import { ThemeService } from '../../../core/services/theme.service';
import { LanguageService } from '../../../core/services/language.service';

interface SphereSkillNode {
  skill: Skill;
  baseX: number;
  baseY: number;
  baseZ: number;
  accentColor: string;
  categoryLabel: string;
}

/**
 * Interactive 3D Skills Globe combining a lazy-loaded Three.js WebGL geodesic
 * wireframe core with razor-sharp, Fibonacci-distributed 3D-projected skill pills.
 * Supports pointer drag-to-orbit with inertia, auto-rotation, hover pause,
 * category color-coding, Light/Dark theme reactivity, and skill click selection.
 */
@Component({
  selector: 'app-skills-globe-3d',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div
      #stage
      class="relative w-full select-none touch-none overflow-hidden rounded-3xl border border-slate-200/80 dark:border-slate-800/90 bg-gradient-to-br from-slate-50/90 via-indigo-50/40 to-purple-50/40 dark:from-slate-900/90 dark:via-indigo-950/35 dark:to-slate-950/95 shadow-lg backdrop-blur-md transition-colors duration-300"
      [style.height.px]="height"
      [class.cursor-grab]="!isDragging()"
      [class.cursor-grabbing]="isDragging()"
      role="region"
      [attr.aria-label]="isKhmer() ? 'ផែនទីជំនាញបច្ចេកវិទ្យា 3D អន្តរកម្ម' : 'Interactive 3D Skills Globe'"
    >
      <!-- Subtle radial ambient center aura -->
      <div
        class="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(99,102,241,0.14),rgba(168,85,247,0.06)_45%,transparent_72%)] dark:bg-[radial-gradient(circle_at_50%_50%,rgba(99,102,241,0.22),rgba(168,85,247,0.1)_45%,transparent_72%)]"
        aria-hidden="true"
      ></div>

      <!-- Three.js WebGL Geodesic Wireframe Sphere Canvas -->
      <canvas
        #canvas
        class="pointer-events-none absolute inset-0 w-full h-full block transition-opacity duration-500"
        [class.opacity-0]="!webglReady()"
        [class.opacity-100]="webglReady()"
        aria-hidden="true"
      ></canvas>

      <!-- Synchronized 3D-Projected Interactive Skill Pills -->
      <div #pillsLayer class="absolute inset-0 pointer-events-none">
        @for (item of sphereNodes(); track item.skill._id || item.skill.name; let i = $index) {
          <button
            type="button"
            [attr.data-node-idx]="i"
            (click)="onSelectSkill(item.skill)"
            (pointerenter)="onPillHover(item.skill)"
            (pointerleave)="onPillLeave()"
            [attr.aria-label]="item.skill.name + ' (' + item.categoryLabel + ')'"
            class="skill-globe-pill pointer-events-auto absolute top-0 left-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border shadow-sm backdrop-blur-md transition-[border-color,background-color,color,box-shadow] duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            [ngClass]="
              activeSkillName() === item.skill.name
                ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-500/35'
                : 'bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 border-slate-200/90 dark:border-slate-700/80 hover:border-indigo-500 dark:hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300'
            "
          >
            <span
              class="w-2 h-2 rounded-full shrink-0"
              [style.backgroundColor]="activeSkillName() === item.skill.name ? '#ffffff' : item.accentColor"
            ></span>
            <span>{{ item.skill.name }}</span>
          </button>
        }
      </div>

      <!-- Top-left interactive hint badge -->
      <div class="pointer-events-none absolute top-3.5 left-4 z-20 flex items-center gap-2">
        <span
          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/70 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shadow-xs"
        >
          <span class="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></span>
          <span>{{ isKhmer() ? 'អូសដើម្បីបង្វិល 3D' : 'Drag to orbit 3D' }}</span>
        </span>
      </div>

      <!-- Top-right quick controls (Pause/Play & Reset) -->
      <div class="absolute top-3.5 right-4 z-20 flex items-center gap-1.5">
        <button
          type="button"
          (click)="toggleAutoRotate()"
          [attr.aria-label]="isAutoRotating() ? 'Pause 3D globe rotation' : 'Resume 3D globe rotation'"
          [title]="isAutoRotating() ? (isKhmer() ? 'ផ្អាកការបង្វិល' : 'Pause rotation') : (isKhmer() ? 'បន្តការបង្វិល' : 'Resume rotation')"
          class="w-8 h-8 rounded-xl bg-white/85 dark:bg-slate-900/85 hover:bg-indigo-600 hover:text-white dark:hover:bg-indigo-500 border border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 flex items-center justify-center shadow-xs backdrop-blur-md transition-colors cursor-pointer"
        >
          <i class="pi text-xs" [ngClass]="isAutoRotating() ? 'pi-pause' : 'pi-play'"></i>
        </button>

        <button
          type="button"
          (click)="resetOrientation()"
          [attr.aria-label]="isKhmer() ? 'កំណត់មុំ 3D ឡើងវិញ' : 'Reset 3D orientation'"
          [title]="isKhmer() ? 'កំណត់ឡើងវិញ' : 'Reset view'"
          class="w-8 h-8 rounded-xl bg-white/85 dark:bg-slate-900/85 hover:bg-indigo-600 hover:text-white dark:hover:bg-indigo-500 border border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 flex items-center justify-center shadow-xs backdrop-blur-md transition-colors cursor-pointer"
        >
          <i class="pi pi-refresh text-xs"></i>
        </button>
      </div>

      <!-- Bottom status / hovered skill readout -->
      <div class="pointer-events-none absolute bottom-3.5 inset-x-4 z-20 flex items-center justify-between gap-2 text-[11px]">
        @if (hoveredSkill()) {
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/85 dark:bg-white/90 text-white dark:text-slate-900 font-semibold shadow-md backdrop-blur-md">
            <span>{{ hoveredSkill()!.name }}</span>
            <span class="opacity-60">•</span>
            <span class="opacity-85">{{ getSkillCategoryName(hoveredSkill()!) }}</span>
          </div>
        } @else {
          <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/75 dark:bg-slate-900/75 border border-slate-200/60 dark:border-slate-800/80 text-slate-500 dark:text-slate-400 font-medium backdrop-blur-md">
            <span>{{ sphereNodes().length }} {{ isKhmer() ? 'បច្ចេកវិទ្យា 3D' : '3D Tech Nodes' }}</span>
          </div>
        }
      </div>
    </div>
  `,
})
export class SkillsGlobe3dComponent implements OnChanges, AfterViewInit, OnDestroy {
  @ViewChild('stage', { static: true }) private stageRef!: ElementRef<HTMLDivElement>;
  @ViewChild('canvas', { static: true }) private canvasRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('pillsLayer', { static: true }) private pillsLayerRef!: ElementRef<HTMLDivElement>;

  /** Skills array from CMS */
  @Input() public skills: Skill[] = [];

  /** Container height in pixels */
  @Input() public height = 380;

  /** Currently highlighted/selected skill name */
  @Input() public selectedSkillName: string | null = null;

  /** Emitted when a user clicks a skill pill on the 3D globe */
  @Output() public readonly skillSelected = new EventEmitter<Skill>();

  private readonly ngZone = inject(NgZone);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly themeService = inject(ThemeService);
  private readonly languageService = inject(LanguageService);

  public readonly isKhmer = this.languageService.isKhmer;
  public readonly sphereNodes = signal<SphereSkillNode[]>([]);
  public readonly isDragging = signal<boolean>(false);
  public readonly isAutoRotating = signal<boolean>(true);
  public readonly webglReady = signal<boolean>(false);
  public readonly hoveredSkill = signal<Skill | null>(null);
  public readonly activeSkillName = signal<string | null>(null);

  private isDestroyed = false;
  private isVisible = true;
  private isTabVisible = true;
  private isHoveringPill = false;
  private prefersReducedMotion = false;
  private rafId: number | null = null;
  private stageWidth = 360;
  private stageHeight = 380;
  private cachedPillButtons: HTMLButtonElement[] = [];
  private pillButtonsDirty = true;

  // Rotation angles & angular velocity (radians)
  private rotX = 0.22;
  private rotY = 0;
  private velX = 0;
  private velY = 0.0045;
  private dragStartX = 0;
  private dragStartY = 0;
  private lastDragX = 0;
  private lastDragY = 0;
  private dragMoved = false;

  // Three.js WebGL objects
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private globeGroup: THREE.Group | null = null;
  private outerWire: THREE.LineSegments | null = null;
  private innerCore: THREE.Mesh | null = null;
  private equatorRing: THREE.Mesh | null = null;
  private meridianRing: THREE.Mesh | null = null;
  private disposables: { dispose: () => void }[] = [];

  // Observers & listeners
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  private boundPointerDown?: (e: PointerEvent) => void;
  private boundPointerMove?: (e: PointerEvent) => void;
  private boundPointerUp?: () => void;
  private boundVisibilityChange?: () => void;

  constructor() {
    effect(() => {
      const dark = this.themeService.isDark();
      this.applyThemeColors(dark);
    });
  }

  public ngOnChanges(changes: SimpleChanges): void {
    if (changes['skills']) {
      this.rebuildSphereNodes();
      this.pillButtonsDirty = true;
      if (isPlatformBrowser(this.platformId)) {
        queueMicrotask(() => {
          this.pillButtonsDirty = true;
          this.projectSkillPills();
        });
      }
    }
    if (changes['selectedSkillName']) {
      this.activeSkillName.set(this.selectedSkillName);
    }
  }

  public ngAfterViewInit(): void {
    if (this.sphereNodes().length === 0) {
      this.rebuildSphereNodes();
    }
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (this.prefersReducedMotion) {
      this.isAutoRotating.set(false);
    }

    this.measureStage();
    this.pillButtonsDirty = true;
    this.attachInteractions();
    this.projectSkillPills();

    // Skip heavy Three.js WebGL sphere on compact mobile viewports or reduced-motion;
    // the interactive 3D-projected CSS skill pills remain fully functional without downloading three.js.
    const isCompactViewport = typeof window !== 'undefined' && window.innerWidth < 768;
    if (!this.prefersReducedMotion && !isCompactViewport) {
      void this.initWebGLSphere();
    }

    if (!this.prefersReducedMotion) {
      this.startLoop();
    }
  }

  public ngOnDestroy(): void {
    this.isDestroyed = true;
    this.stopLoop();
    this.detachInteractions();
    this.disposeWebGL();
  }

  public toggleAutoRotate(): void {
    const next = !this.isAutoRotating();
    this.isAutoRotating.set(next);
    if (next) {
      this.velY = 0.0045;
      this.startLoop();
    }
  }

  public resetOrientation(): void {
    this.rotX = 0.22;
    this.rotY = 0;
    this.velX = 0;
    this.velY = this.isAutoRotating() ? 0.0045 : 0;
    this.projectSkillPills();
    this.syncWebGLRotation();
  }

  public onSelectSkill(skill: Skill): void {
    if (this.dragMoved) {
      return;
    }
    this.activeSkillName.set(skill.name);
    this.skillSelected.emit(skill);
  }

  public onPillHover(skill: Skill): void {
    this.isHoveringPill = true;
    this.hoveredSkill.set(skill);
  }

  public onPillLeave(): void {
    this.isHoveringPill = false;
    this.hoveredSkill.set(null);
  }

  public getSkillCategoryName(skill: Skill): string {
    return this.isKhmer()
      ? skill.category?.kh || skill.category?.en || 'General'
      : skill.category?.en || 'General';
  }

  private rebuildSphereNodes(): void {
    const sourceSkills = (this.skills || []).filter((s) => s.isVisible !== false).slice(0, 32);
    const total = sourceSkills.length;
    if (total === 0) {
      this.sphereNodes.set([]);
      return;
    }

    // Golden-angle Fibonacci sphere distribution for uniform 3D spacing
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const nodes: SphereSkillNode[] = sourceSkills.map((skill, idx) => {
      const y = total === 1 ? 0 : 1 - (idx / (total - 1)) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * idx;
      const x = Math.cos(theta) * radiusAtY;
      const z = Math.sin(theta) * radiusAtY;

      return {
        skill,
        baseX: x,
        baseY: y,
        baseZ: z,
        accentColor: this.getAccentColor(skill.category?.en || ''),
        categoryLabel: skill.category?.en || 'General',
      };
    });

    this.sphereNodes.set(nodes);
  }

  private getAccentColor(categoryEn: string): string {
    const c = categoryEn.toLowerCase();
    if (c.includes('front') || c.includes('ui') || c.includes('web')) return '#6366f1';
    if (c.includes('back') || c.includes('api') || c.includes('server')) return '#a855f7';
    if (c.includes('data') || c.includes('db') || c.includes('sql')) return '#10b981';
    if (c.includes('ai') || c.includes('ml') || c.includes('machine')) return '#f59e0b';
    if (c.includes('devops') || c.includes('tool') || c.includes('cloud')) return '#0ea5e9';
    return '#ec4899';
  }

  private async initWebGLSphere(): Promise<void> {
    if (!this.supportsWebGL()) {
      return;
    }

    try {
      const THREE_NS = await import('three');
      if (this.isDestroyed) {
        return;
      }

      this.ngZone.runOutsideAngular(() => {
        const stage = this.stageRef.nativeElement;
        const canvas = this.canvasRef.nativeElement;
        const width = Math.max(stage.clientWidth, 280);
        const height = Math.max(stage.clientHeight, 260);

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

        const camera = new THREE_NS.PerspectiveCamera(42, width / height, 0.1, 100);
        camera.position.set(0, 0, 6.2);
        this.camera = camera;

        const globeGroup = new THREE_NS.Group();
        scene.add(globeGroup);
        this.globeGroup = globeGroup;

        // Geodesic outer wireframe sphere
        const sphereGeo = new THREE_NS.IcosahedronGeometry(1.78, 2);
        const wireGeo = new THREE_NS.WireframeGeometry(sphereGeo);
        const wireMat = new THREE_NS.LineBasicMaterial({
          color: 0x6366f1,
          transparent: true,
          opacity: 0.2,
        });
        const outerWire = new THREE_NS.LineSegments(wireGeo, wireMat);
        globeGroup.add(outerWire);
        this.outerWire = outerWire;

        // Soft glowing center core
        const coreGeo = new THREE_NS.OctahedronGeometry(0.52, 1);
        const coreMat = new THREE_NS.MeshBasicMaterial({
          color: 0x818cf8,
          wireframe: true,
          transparent: true,
          opacity: 0.35,
        });
        const innerCore = new THREE_NS.Mesh(coreGeo, coreMat);
        globeGroup.add(innerCore);
        this.innerCore = innerCore;

        // Equator & meridian accent rings
        const ringGeo = new THREE_NS.TorusGeometry(2.05, 0.01, 10, 84);
        const eqMat = new THREE_NS.MeshBasicMaterial({
          color: 0x6366f1,
          transparent: true,
          opacity: 0.26,
        });
        const equatorRing = new THREE_NS.Mesh(ringGeo, eqMat);
        equatorRing.rotation.x = Math.PI / 2;
        globeGroup.add(equatorRing);
        this.equatorRing = equatorRing;

        const merMat = new THREE_NS.MeshBasicMaterial({
          color: 0xa855f7,
          transparent: true,
          opacity: 0.2,
        });
        const meridianRing = new THREE_NS.Mesh(ringGeo, merMat);
        meridianRing.rotation.y = Math.PI / 3;
        globeGroup.add(meridianRing);
        this.meridianRing = meridianRing;

        this.disposables.push(
          sphereGeo,
          wireGeo,
          wireMat,
          coreGeo,
          coreMat,
          ringGeo,
          eqMat,
          merMat,
        );

        this.applyThemeColors(this.themeService.isDark());
        this.syncWebGLRotation();
      });

      this.webglReady.set(true);
    } catch {
      // Fallback gracefully to HTML 3D-projected pills without WebGL core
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
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      return false;
    }
  }

  private applyThemeColors(isDark: boolean): void {
    if (this.outerWire) {
      const mat = this.outerWire.material as THREE.LineBasicMaterial;
      mat.color.setHex(isDark ? 0x818cf8 : 0x4f46e5);
      mat.opacity = isDark ? 0.24 : 0.14;
    }
    if (this.innerCore) {
      const mat = this.innerCore.material as THREE.MeshBasicMaterial;
      mat.color.setHex(isDark ? 0xa78bfa : 0x6366f1);
      mat.opacity = isDark ? 0.36 : 0.22;
    }
    if (this.equatorRing) {
      const mat = this.equatorRing.material as THREE.MeshBasicMaterial;
      mat.color.setHex(isDark ? 0x818cf8 : 0x4f46e5);
      mat.opacity = isDark ? 0.3 : 0.18;
    }
    if (this.meridianRing) {
      const mat = this.meridianRing.material as THREE.MeshBasicMaterial;
      mat.color.setHex(isDark ? 0xc084fc : 0x9333ea);
      mat.opacity = isDark ? 0.24 : 0.15;
    }
    this.syncWebGLRotation();
  }

  private attachInteractions(): void {
    const stage = this.stageRef.nativeElement;

    this.ngZone.runOutsideAngular(() => {
      this.boundPointerDown = (e: PointerEvent) => {
        if ((e.target as HTMLElement)?.closest('button')) {
          // Allow button clicks without hijacking drag unless moved
          this.dragStartX = e.clientX;
          this.dragStartY = e.clientY;
          this.lastDragX = e.clientX;
          this.lastDragY = e.clientY;
          this.dragMoved = false;
          return;
        }
        this.isDragging.set(true);
        this.dragStartX = e.clientX;
        this.dragStartY = e.clientY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.dragMoved = false;
        this.startLoop();
      };

      this.boundPointerMove = (e: PointerEvent) => {
        if (!this.isDragging()) {
          return;
        }
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;

        if (
          Math.abs(e.clientX - this.dragStartX) > 4 ||
          Math.abs(e.clientY - this.dragStartY) > 4
        ) {
          this.dragMoved = true;
        }

        this.velY = dx * 0.0055;
        this.velX = dy * 0.0055;
        this.rotY += this.velY;
        this.rotX = Math.max(-1.25, Math.min(1.25, this.rotX + this.velX));

        // Let the active RAF loop render once per frame; render immediately only when RAF is inactive
        if (this.rafId === null) {
          this.projectSkillPills();
          this.syncWebGLRotation();
        }
      };

      this.boundPointerUp = () => {
        if (this.isDragging()) {
          this.isDragging.set(false);
        }
      };

      this.boundVisibilityChange = () => {
        this.isTabVisible = document.visibilityState === 'visible';
        if (this.isTabVisible && this.isVisible && !this.prefersReducedMotion && this.isAutoRotating()) {
          this.startLoop();
        } else if (!this.isTabVisible) {
          this.stopLoop();
        }
      };

      stage.addEventListener('pointerdown', this.boundPointerDown, { passive: true });
      window.addEventListener('pointermove', this.boundPointerMove, { passive: true });
      window.addEventListener('pointerup', this.boundPointerUp, { passive: true });
      window.addEventListener('pointercancel', this.boundPointerUp, { passive: true });
      document.addEventListener('visibilitychange', this.boundVisibilityChange);
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(stage);
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          this.isVisible = entry.isIntersecting;
          if (this.isVisible && this.isTabVisible && !this.prefersReducedMotion) {
            this.startLoop();
          } else {
            this.stopLoop();
          }
        },
        { threshold: 0.05 },
      );
      this.intersectionObserver.observe(stage);
    }
  }

  private detachInteractions(): void {
    const stage = this.stageRef?.nativeElement;
    if (stage && this.boundPointerDown) {
      stage.removeEventListener('pointerdown', this.boundPointerDown);
    }
    if (typeof window !== 'undefined') {
      if (this.boundPointerMove) {
        window.removeEventListener('pointermove', this.boundPointerMove);
      }
      if (this.boundPointerUp) {
        window.removeEventListener('pointerup', this.boundPointerUp);
        window.removeEventListener('pointercancel', this.boundPointerUp);
      }
    }
    if (typeof document !== 'undefined' && this.boundVisibilityChange) {
      document.removeEventListener('visibilitychange', this.boundVisibilityChange);
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;
    this.cachedPillButtons = [];
  }

  private measureStage(): void {
    const stage = this.stageRef?.nativeElement;
    if (!stage) return;
    this.stageWidth = stage.clientWidth || 360;
    this.stageHeight = stage.clientHeight || this.height;
  }

  private handleResize(): void {
    const stage = this.stageRef?.nativeElement;
    if (!stage) return;

    this.measureStage();
    const width = Math.max(this.stageWidth, 1);
    const height = Math.max(this.stageHeight, 1);

    if (this.renderer && this.camera) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height, false);
    }

    this.projectSkillPills();
    this.syncWebGLRotation();
  }

  private startLoop(): void {
    if (this.rafId !== null || this.isDestroyed) {
      return;
    }

    this.ngZone.runOutsideAngular(() => {
      const tick = () => {
        if (this.isDestroyed || !this.isVisible || !this.isTabVisible) {
          this.rafId = null;
          return;
        }

        if (!this.isDragging()) {
          if (this.isAutoRotating() && !this.isHoveringPill) {
            // Smoothly converge toward steady gentle spin
            this.velY += (0.0042 - this.velY) * 0.04;
            this.velX *= 0.94;
          } else {
            // Inertia damping
            this.velX *= 0.92;
            this.velY *= 0.92;
          }

          this.rotY += this.velY;
          this.rotX = Math.max(-1.25, Math.min(1.25, this.rotX + this.velX));
        }

        this.projectSkillPills();
        this.syncWebGLRotation();

        // If auto-rotation is off and momentum has settled, pause RAF to save CPU
        const isStill =
          !this.isDragging() &&
          (!this.isAutoRotating() || this.isHoveringPill) &&
          Math.abs(this.velX) < 0.0001 &&
          Math.abs(this.velY) < 0.0001;

        if (isStill && !this.isAutoRotating()) {
          this.rafId = null;
          return;
        }

        this.rafId = requestAnimationFrame(tick);
      };

      this.rafId = requestAnimationFrame(tick);
    });
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private projectSkillPills(): void {
    const pillsLayer = this.pillsLayerRef?.nativeElement;
    if (!pillsLayer) {
      return;
    }

    const width = this.stageWidth || 360;
    const height = this.stageHeight || this.height;
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.36;
    const perspective = radius * 3.1;

    const sinY = Math.sin(this.rotY);
    const cosY = Math.cos(this.rotY);
    const sinX = Math.sin(this.rotX);
    const cosX = Math.cos(this.rotX);

    const nodes = this.sphereNodes();
    if (this.pillButtonsDirty || this.cachedPillButtons.length !== nodes.length) {
      this.cachedPillButtons = Array.from(
        pillsLayer.querySelectorAll<HTMLButtonElement>('[data-node-idx]'),
      );
      this.pillButtonsDirty = this.cachedPillButtons.length !== nodes.length;
    }

    for (const btn of this.cachedPillButtons) {
      const idx = Number(btn.dataset['nodeIdx']);
      const node = nodes[idx];
      if (!node) continue;

      // Rotate around Y axis, then X axis
      const x1 = node.baseX * cosY - node.baseZ * sinY;
      const z1 = node.baseX * sinY + node.baseZ * cosY;
      const y2 = node.baseY * cosX - z1 * sinX;
      const z2 = node.baseY * sinX + z1 * cosX;

      const x3d = x1 * radius;
      const y3d = y2 * radius;
      const z3d = z2 * radius;

      const depthScale = perspective / (perspective - z3d);
      const screenX = cx + x3d * depthScale;
      const screenY = cy + y3d * depthScale;

      // Normalize depth [-1, 1] -> [0, 1]
      const depthNorm = (z2 + 1) * 0.5;
      const scale = 0.72 + depthNorm * 0.42;
      const opacity = 0.28 + depthNorm * 0.72;
      const zIndex = Math.round(depthNorm * 100);

      btn.style.transform = `translate3d(${screenX.toFixed(1)}px, ${screenY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      btn.style.opacity = opacity.toFixed(3);
      btn.style.zIndex = String(zIndex);
    }
  }

  private syncWebGLRotation(): void {
    if (!this.renderer || !this.scene || !this.camera || !this.globeGroup) {
      return;
    }

    this.globeGroup.rotation.y = this.rotY;
    this.globeGroup.rotation.x = this.rotX;

    if (this.innerCore) {
      this.innerCore.rotation.y = -this.rotY * 1.4;
      this.innerCore.rotation.z = this.rotX * 1.2;
    }

    this.renderer.render(this.scene, this.camera);
  }

  private disposeWebGL(): void {
    for (const item of this.disposables) {
      try {
        item.dispose();
      } catch {
        // ignore disposal errors
      }
    }
    this.disposables = [];

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.globeGroup = null;
  }
}
