import { Component, OnInit, OnDestroy, HostListener, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet, Router, RouterLink, NavigationEnd, ActivatedRoute } from '@angular/router';
import { Subscription, catchError, filter, of } from 'rxjs';
import { ScrollTopModule } from 'primeng/scrolltop';
import { ArrowUp } from '@primeicons/angular/arrow-up';
import { HeaderComponent, FooterComponent, HeroScene3dComponent } from '../../../shared';
import { SeoService } from '../../../core/services/seo.service';
import { PortfolioService } from '../../../core/services/portfolio.service';
import { AuthService } from '../../../core/services/auth.service';
import { LanguageService } from '../../../core/services/language.service';

@Component({
  selector: 'app-public-layout',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    RouterLink,
    HeaderComponent,
    FooterComponent,
    HeroScene3dComponent,
    ScrollTopModule,
    ArrowUp,
  ],
  template: `
    @if (isBlockedByMaintenance()) {
      <div class="min-h-screen flex items-center justify-center px-6 py-16 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <div class="max-w-lg w-full text-center space-y-6 p-8 sm:p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
          <div class="w-16 h-16 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <i class="pi pi-wrench text-2xl"></i>
          </div>
          <div class="space-y-2">
            <span class="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-100/80 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
              {{ isKhmer() ? 'កំពុងថែទាំប្រព័ន្ធ' : 'Scheduled Maintenance' }}
            </span>
            <h1 class="text-2xl sm:text-3xl font-black tracking-tight">
              {{ isKhmer() ? 'គេហទំព័រកំពុងស្ថិតក្រោមការថែទាំ' : "We'll Be Back Soon" }}
            </h1>
            <p class="text-sm text-slate-600 dark:text-slate-400 leading-relaxed" [class.font-khmer]="isKhmer()">
              {{ isKhmer()
                ? 'គេហទំព័រផលប័ត្រនេះកំពុងត្រូវបានធ្វើបច្ចុប្បន្នភាពជាបណ្ដោះអាសន្ន។ សូមត្រឡប់មកពិនិត្យមើលម្ដងទៀតក្នុងពេលឆាប់ៗនេះ។'
                : 'This portfolio is currently undergoing scheduled maintenance and upgrades. Please check back again shortly.' }}
            </p>
          </div>
          <div class="pt-2">
            <a
              routerLink="/admin/login"
              class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-all no-underline"
            >
              <i class="pi pi-shield text-xs"></i>
              <span>{{ isKhmer() ? 'ចូលប្រព័ន្ធគ្រប់គ្រង (Admin)' : 'Administrator Login' }}</span>
            </a>
          </div>
        </div>
      </div>
    } @else {
      <div
        class="min-h-screen flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300 relative"
      >
        <!-- Global Interactive 3D WebGL Background across all public pages -->
        <div
          class="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none"
          aria-hidden="true"
        >
          @defer (on timer(1200ms)) {
            <app-hero-scene-3d mode="hero" [intensity]="0.85"></app-hero-scene-3d>
          } @placeholder {
            <div class="w-full h-full"></div>
          }
          <div class="absolute -top-24 -left-24 w-96 h-96 bg-indigo-500/8 dark:bg-indigo-500/12 rounded-full blur-3xl"></div>
          <div class="absolute bottom-0 -right-24 w-96 h-96 bg-purple-500/8 dark:bg-purple-500/12 rounded-full blur-3xl"></div>
        </div>

        @if (maintenanceMode()) {
          <div class="bg-amber-500 text-slate-950 text-xs font-bold py-1.5 px-4 text-center flex items-center justify-center gap-2 z-[60]">
            <i class="pi pi-exclamation-triangle text-xs"></i>
            <span>Maintenance Mode is ON (public visitors see the maintenance page; previewing as Admin)</span>
            <a routerLink="/admin/settings" class="underline font-extrabold hover:text-slate-800">Manage Settings</a>
          </div>
        }
        <a
          href="#main-content"
          class="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-indigo-600 focus:text-white focus:rounded-xl focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 font-bold text-sm transition-all"
          id="skip-to-content"
        >
          Skip to main content
        </a>
        <app-header class="sticky top-0 z-50 block w-full"></app-header>
        <main class="flex-1 relative z-10" id="main-content" tabindex="-1">
          <router-outlet></router-outlet>
        </main>
        <app-footer class="relative z-10"></app-footer>

        <!-- PrimeNG Scroll Top Floating Button -->
        <p-scrolltop
          [threshold]="150"
          styleClass="portfolio-scrolltop"
          [buttonProps]="{ raised: true, rounded: true, iconOnly: true }"
        >
          <ng-template #icon>
            <svg data-p-icon="arrow-up"></svg>
          </ng-template>
        </p-scrolltop>
      </div>
    }
  `,
})
export class PublicLayoutComponent implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly seoService = inject(SeoService);
  private readonly portfolioService = inject(PortfolioService, { optional: true });
  private readonly authService = inject(AuthService, { optional: true });
  private readonly languageService = inject(LanguageService, { optional: true });
  private navSub?: Subscription;
  private syncSub?: Subscription;

  public readonly maintenanceMode = signal<boolean>(false);
  public readonly isKhmer = computed(() => this.languageService?.isKhmer() ?? false);
  public readonly isBlockedByMaintenance = computed<boolean>(() => {
    if (!this.maintenanceMode()) return false;
    const isAdmin = this.authService?.isAuthenticated() || this.authService?.hasSessionHint();
    return !isAdmin;
  });

  ngOnInit(): void {
    this.loadSiteStatus();
    this.syncSeo();
    this.navSub = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        this.syncSeo();
      });

    if (this.portfolioService?.dataMutated$) {
      this.syncSub = this.portfolioService.dataMutated$.subscribe((mutation) => {
        if (!mutation.type || mutation.type === 'settings' || mutation.type === 'cv') {
          this.loadSiteStatus();
        }
      });
    }
  }

  @HostListener('window:focus')
  public onWindowFocus(): void {
    this.loadSiteStatus();
  }

  ngOnDestroy(): void {
    this.navSub?.unsubscribe();
    this.syncSub?.unsubscribe();
  }

  private loadSiteStatus(): void {
    if (!this.portfolioService || typeof this.portfolioService.getSiteStatus !== 'function') {
      return;
    }
    this.portfolioService
      .getSiteStatus()
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        if (res?.data) {
          this.maintenanceMode.set(Boolean(res.data.maintenanceMode));
          const lang = this.isKhmer() ? 'kh' : 'en';
          const siteTitle = res.data.siteTitle?.[lang] || res.data.siteTitle?.en;
          const siteDescription = res.data.siteDescription?.[lang] || res.data.siteDescription?.en;
          this.seoService.applySiteSettings(siteTitle, siteDescription);
          this.syncSeo();
        }
      });
  }

  private syncSeo(): void {
    let currentRoute: ActivatedRoute | null = this.activatedRoute;
    while (currentRoute.firstChild) {
      currentRoute = currentRoute.firstChild;
    }

    if (currentRoute) {
      const data = currentRoute.snapshot.data || {};
      const title = data['title'] || currentRoute.snapshot.routeConfig?.title;
      const description = data['description'];
      const keywords = data['keywords'];
      const robots = data['robots'];

      this.seoService.updateMetaTags({
        title: typeof title === 'string' ? title.replace(' | Dim Sareach', '') : undefined,
        description: typeof description === 'string' ? description : undefined,
        keywords: typeof keywords === 'string' ? keywords : undefined,
        robots: typeof robots === 'string' ? robots : undefined,
      });
    }
  }
}

