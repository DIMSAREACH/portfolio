import { Component, OnInit, OnDestroy, HostListener, ElementRef, inject, signal, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, catchError, of, Subscription, switchMap, tap } from 'rxjs';
import { PortfolioService } from '../../../core/services/portfolio.service';
import { LanguageService } from '../../../core/services/language.service';
import { SeoService } from '../../../core/services/seo.service';
import {
  Profile,
  Project,
  Skill,
  Experience,
  Education,
  SocialLink,
  Settings,
  Category,
  BilingualField,
} from '../../../core/models';
import { formatCalendarDate } from '../../../core/utils/date-utils';
import {
  SkeletonLoaderComponent,
  LocalizePipe,
  ProjectCardComponent,
  CountUpDirective,
  Tilt3dDirective,
  HeroScene3dComponent,
  SkillsGlobe3dComponent,
} from '../../../shared';

// PrimeNG UI Modules
import { ButtonModule } from 'primeng/button';
import { AnimateOnScrollModule } from 'primeng/animateonscroll';
import { CardModule } from 'primeng/card';
import { TagModule } from 'primeng/tag';
import { ChipModule } from 'primeng/chip';
import { TimelineModule } from 'primeng/timeline';
import { TooltipModule } from 'primeng/tooltip';
import { DividerModule } from 'primeng/divider';
import { ProgressBarModule } from 'primeng/progressbar';
import { AvatarModule } from 'primeng/avatar';
import { BadgeModule } from 'primeng/badge';
import { CarouselModule } from 'primeng/carousel';
import { ChevronLeft } from '@primeicons/angular/chevron-left';
import { ChevronRight } from '@primeicons/angular/chevron-right';

export interface SkillCategoryGroup {
  categoryName: string;
  skills: Skill[];
}

export interface TimelineItem {
  title: { en: string; kh: string } | string;
  organization: { en: string; kh: string } | string;
  period: string;
  description?: { en: string; kh: string } | string;
  technologies: string[];
  icon: string;
  color: string;
  isCurrent?: boolean;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    SkeletonLoaderComponent,
    LocalizePipe,
    ButtonModule,
    AnimateOnScrollModule,
    CardModule,
    TagModule,
    ChipModule,
    TimelineModule,
    TooltipModule,
    DividerModule,
    ProgressBarModule,
    AvatarModule,
    BadgeModule,
    CarouselModule,
    ChevronLeft,
    ChevronRight,
    ProjectCardComponent,
    CountUpDirective,
    Tilt3dDirective,
    HeroScene3dComponent,
    SkillsGlobe3dComponent,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent implements OnInit, OnDestroy {
  private readonly portfolioService = inject(PortfolioService);
  private readonly languageService = inject(LanguageService);
  private readonly seoService = inject(SeoService);
  private readonly elementRef = inject(ElementRef<HTMLElement>);

  public readonly isKhmer = this.languageService.isKhmer;
  public readonly isLoading = signal<boolean>(true);

  // Typewriter Animation Signals & Internal State
  public readonly typewriterWords = computed<string[]>(() => {
    if (this.isKhmer()) {
      return ['អ្នកអភិវឌ្ឍន៍ Full-Stack', 'និស្សិតវិទ្យាសាស្ត្រកុំព្យូទ័រ'];
    }
    return ['Full-Stack Developer', 'Computer Science Student'];
  });

  public readonly typewriterText = signal<string>('Full-Stack Developer');
  private typewriterTimeout: ReturnType<typeof setTimeout> | null = null;
  private currentWordIndex = 0;
  private currentCharIndex = 'Full-Stack Developer'.length;
  private isDeleting = false;

  constructor() {
    effect(() => {
      const words = this.typewriterWords();
      this.resetTypewriter(words);
    });

    // Re-label PrimeNG 22 carousel indicator buttons whenever loading/data/viewport changes
    effect(() => {
      const loading = this.isLoading();
      const count = this.featuredProjects().length;
      const slides = this.carouselSlidesPerPage();
      if (!loading && count > 0 && slides > 0 && typeof window !== 'undefined') {
        setTimeout(() => this.labelCarouselIndicators(), 0);
        setTimeout(() => this.labelCarouselIndicators(), 250);
      }
    });
  }

  private indicatorObserver: MutationObserver | null = null;

  private labelCarouselIndicators(): void {
    const host = this.elementRef?.nativeElement as HTMLElement | undefined;
    if (!host) return;
    const buttons = host.querySelectorAll<HTMLButtonElement>('button[data-part="indicator"]');
    buttons.forEach((btn, idx) => {
      const expected = `Go to project slide ${idx + 1}`;
      if (btn.getAttribute('aria-label') !== expected) {
        btn.setAttribute('aria-label', expected);
      }
    });
  }

  private resetTypewriter(words: string[]): void {
    if (this.typewriterTimeout) {
      clearTimeout(this.typewriterTimeout);
      this.typewriterTimeout = null;
    }

    if (!words || words.length === 0) return;

    this.currentWordIndex = 0;
    this.isDeleting = false;
    const initialWord = words[0];
    this.typewriterText.set(initialWord);
    this.currentCharIndex = initialWord.length;

    // Pause on the full word for 2.2 seconds before starting backspace
    this.typewriterTimeout = setTimeout(() => {
      this.isDeleting = true;
      this.tickTypewriter();
    }, 2200);
  }

  private tickTypewriter(): void {
    const words = this.typewriterWords();
    if (!words || words.length === 0) return;

    const currentWord = words[this.currentWordIndex % words.length];

    if (this.isDeleting) {
      this.currentCharIndex--;
      this.typewriterText.set(currentWord.substring(0, Math.max(0, this.currentCharIndex)));

      if (this.currentCharIndex <= 0) {
        this.isDeleting = false;
        this.currentWordIndex = (this.currentWordIndex + 1) % words.length;
        // Brief pause when empty before typing next role
        this.typewriterTimeout = setTimeout(() => this.tickTypewriter(), 400);
        return;
      }

      this.typewriterTimeout = setTimeout(() => this.tickTypewriter(), 45);
    } else {
      this.currentCharIndex++;
      this.typewriterText.set(currentWord.substring(0, Math.min(currentWord.length, this.currentCharIndex)));

      if (this.currentCharIndex >= currentWord.length) {
        this.isDeleting = true;
        // Pause on the full word for 2.2 seconds
        this.typewriterTimeout = setTimeout(() => this.tickTypewriter(), 2200);
        return;
      }

      this.typewriterTimeout = setTimeout(() => this.tickTypewriter(), 85);
    }
  }

  public ngOnDestroy(): void {
    if (this.typewriterTimeout) {
      clearTimeout(this.typewriterTimeout);
      this.typewriterTimeout = null;
    }
    if (this.indicatorObserver) {
      this.indicatorObserver.disconnect();
      this.indicatorObserver = null;
    }
    if (this.resizeListener && typeof window !== 'undefined') {
      window.removeEventListener('resize', this.resizeListener);
      this.resizeListener = null;
    }
    this.syncSub?.unsubscribe();
    this.loadSub?.unsubscribe();
    this.seoService.removeStructuredData('seo-home-schema');
  }

  public readonly profile = signal<Profile | null>(null);
  public readonly featuredProjects = signal<Project[]>([]);
  public readonly totalProjectsCount = signal<number>(0);
  public readonly carouselSlidesPerPage = signal<number>(2.5);
  private resizeListener: (() => void) | null = null;
  public readonly skills = signal<Skill[]>([]);
  public readonly experiences = signal<Experience[]>([]);
  public readonly education = signal<Education[]>([]);
  public readonly socialLinks = signal<SocialLink[]>([]);
  public readonly settings = signal<Settings | null>(null);
  public readonly selectedGlobeSkill = signal<string | null>(null);

  public onGlobeSkillSelect(skill: Skill): void {
    const current = this.selectedGlobeSkill();
    this.selectedGlobeSkill.set(current === skill.name ? null : skill.name);
  }

  /**
   * Social links synchronized directly from Admin CMS
   */
  public readonly filteredSocialLinks = computed<SocialLink[]>(() => {
    const links = this.socialLinks();
    if (!links || links.length === 0) {
      return [];
    }
    return [...links]
      .filter((l) => l.isVisible !== false)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  });

  /**
   * Latest education entry for summary card
   */
  public readonly latestEducation = computed<Education | null>(() => {
    const list = this.education();
    return list.length > 0 ? list[0] : null;
  });

  /**
   * Dynamic metrics computed from live database entries
   */
  public readonly metricsProjects = computed<string>(() => {
    const count = this.totalProjectsCount() || this.featuredProjects().length;
    return count > 0 ? `${count}+` : '0';
  });

  public readonly metricsSkills = computed<string>(() => {
    const count = this.skills().length;
    return count > 0 ? `${count}+` : '0';
  });

  /**
   * Skills grouped by category for structured overview
   */
  public readonly skillsGrouped = computed<SkillCategoryGroup[]>(() => {
    const allSkills = this.skills();
    const groupsMap = new Map<string, Skill[]>();

    for (const skill of allSkills) {
      const cat = skill.category?.en || 'General';
      if (!groupsMap.has(cat)) {
        groupsMap.set(cat, []);
      }
      groupsMap.get(cat)!.push(skill);
    }

    return Array.from(groupsMap.entries()).map(([categoryName, skills]) => ({
      categoryName,
      skills,
    }));
  });

  /**
   * Interactive timeline items for Career Journey section
   */
  public readonly timelineEvents = computed<TimelineItem[]>(() => {
    const exps = this.experiences();
    return exps.map((exp, idx) => ({
      title: exp.title,
      organization: exp.organization,
      period: `${this.formatDate(exp.startDate)} - ${
        exp.isCurrent
          ? this.isKhmer()
            ? 'បច្ចុប្បន្ន'
            : 'Present'
          : this.formatDate(exp.endDate)
      }`,
      description: exp.description,
      technologies: exp.technologies || [],
      icon: exp.isCurrent ? 'pi pi-bolt' : 'pi pi-briefcase',
      color: idx % 2 === 0 ? '#6366f1' : '#8b5cf6',
      isCurrent: exp.isCurrent,
    }));
  });

  public get cvDownloadUrl(): string {
    return this.portfolioService.getCvDownloadUrl();
  }

  private syncSub?: Subscription;
  private loadSub?: Subscription;

  public ngOnInit(): void {
    this.updateSlidesPerPage();
    if (typeof window !== 'undefined') {
      this.resizeListener = () => this.updateSlidesPerPage();
      window.addEventListener('resize', this.resizeListener);

      const host = this.elementRef?.nativeElement as HTMLElement | undefined;
      if (host && typeof MutationObserver !== 'undefined') {
        this.indicatorObserver = new MutationObserver(() => {
          this.labelCarouselIndicators();
        });
        this.indicatorObserver.observe(host, { childList: true, subtree: true });
      }
    }
    this.loadHomeData();

    this.syncSub = this.portfolioService?.dataMutated$?.subscribe(() => {
      this.loadHomeData();
    });
  }

  private lastLoadedTimestamp = 0;

  @HostListener('window:focus')
  public onWindowFocus(): void {
    const now = Date.now();
    // Only refresh in background if user was away for more than 5 minutes
    if (now - this.lastLoadedTimestamp > 5 * 60 * 1000) {
      this.loadHomeData(false);
    }
  }

  private updateSlidesPerPage(): void {
    if (typeof window === 'undefined') return;
    const width = window.innerWidth;
    if (width < 640) {
      this.carouselSlidesPerPage.set(1.15);
    } else if (width < 1024) {
      this.carouselSlidesPerPage.set(1.75);
    } else {
      this.carouselSlidesPerPage.set(2.5);
    }
  }

  public loadHomeData(forceLoading = false): void {
    // Only show skeleton cards on initial load when no data exists yet
    if (forceLoading || !this.profile()) {
      this.isLoading.set(true);
    }

    this.loadSub?.unsubscribe();

    // Wave 1: prioritize hero-critical endpoints (profile, social links, settings) so the LCP hero image
    // is discovered immediately without competing against below-the-fold API requests.
    const heroWave$ = forkJoin({
      profile: this.portfolioService.getProfile().pipe(
        tap((res) => {
          if (res?.data) {
            this.profile.set(res.data);
          }
        }),
        catchError(() => of(null)),
      ),
      socialLinks: this.portfolioService.getSocialLinks().pipe(
        tap((res) => {
          if (res?.data) {
            this.socialLinks.set(res.data);
          }
        }),
        catchError(() => of(null)),
      ),
      settings: this.portfolioService.getSettings().pipe(
        tap((res) => {
          if (res?.data) {
            this.settings.set(res.data);
          }
        }),
        catchError(() => of(null)),
      ),
    });

    // Wave 2: load below-the-fold sections once hero data has been received.
    this.loadSub = heroWave$
      .pipe(
        tap((hero) => {
          if (hero.profile?.data) {
            this.profile.set(hero.profile.data);
          }
          if (hero.socialLinks?.data) {
            this.socialLinks.set(hero.socialLinks.data);
          }
          if (hero.settings?.data) {
            this.settings.set(hero.settings.data);
          }
        }),
        switchMap(() =>
          forkJoin({
            projects: this.portfolioService.getFeaturedProjects(6).pipe(catchError(() => of(null))),
            skills: this.portfolioService.getSkills().pipe(catchError(() => of(null))),
            experiences: this.portfolioService.getExperiences().pipe(catchError(() => of(null))),
            education: this.portfolioService.getEducation().pipe(catchError(() => of(null))),
          }),
        ),
      )
      .subscribe({
        next: (results) => {
          if (results.projects?.data) {
            const projectData = results.projects.data;
            const items =
              'items' in projectData
                ? projectData.items
                : (projectData as unknown as Project[]);
            this.featuredProjects.set(items || []);

            const total =
              'pagination' in projectData && projectData.pagination?.total !== undefined
                ? projectData.pagination.total
                : (items?.length || 0);
            this.totalProjectsCount.set(total);
          } else {
            this.featuredProjects.set([]);
            this.totalProjectsCount.set(0);
          }

          if (results.skills?.data) {
            this.skills.set(results.skills.data);
          }
          if (results.experiences?.data) {
            this.experiences.set(results.experiences.data);
          }
          if (results.education?.data) {
            this.education.set(results.education.data);
          }
          this.updateHomeStructuredData();
          this.lastLoadedTimestamp = Date.now();
          this.isLoading.set(false);
        },
        error: () => {
          this.lastLoadedTimestamp = Date.now();
          this.isLoading.set(false);
        },
      });
  }

  private updateHomeStructuredData(): void {
    const profile = this.profile();
    const name = profile?.fullName?.en || 'Dim Sareach';
    const jobTitle = profile?.title?.en || 'Full Stack Developer';
    const description =
      profile?.introduction?.en || this.seoService.defaultDescription;
    const siteUrl = this.seoService.resolveAbsoluteUrl('/');
    const profileImage = profile?.profileImage
      ? this.seoService.resolveAbsoluteUrl(profile.profileImage)
      : undefined;

    if (profileImage) {
      this.seoService.updateMetaTags({
        description,
        image: profileImage,
      });
    }

    const sameAs = this.filteredSocialLinks()
      .map((link) => link.url)
      .filter((url) => typeof url === 'string' && /^https?:\/\//i.test(url));

    this.seoService.setStructuredData(
      [
        {
          '@context': 'https://schema.org',
          '@type': 'Person',
          name,
          jobTitle,
          description,
          url: siteUrl,
          ...(profileImage ? { image: profileImage } : {}),
          ...(sameAs.length > 0 ? { sameAs } : {}),
        },
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: this.settings()?.siteTitle?.en || this.seoService.siteName,
          url: siteUrl,
        },
      ],
      'seo-home-schema',
    );
  }

  public getSocialIcon(platform: string): string {
    const p = platform.toLowerCase();
    if (p.includes('git')) return 'pi pi-github';
    if (p.includes('link')) return 'pi pi-linkedin';
    if (p.includes('twit') || p === 'x') return 'pi pi-twitter';
    if (p.includes('tele')) return 'pi pi-telegram';
    if (p.includes('face')) return 'pi pi-facebook';
    if (p.includes('mail')) return 'pi pi-envelope';
    if (p.includes('insta')) return 'pi pi-instagram';
    return 'pi pi-globe';
  }

  public formatYear(date: string | Date | undefined): string {
    if (!date) {
      return '';
    }
    const d = new Date(date);
    return isNaN(d.getFullYear()) ? String(date) : d.getFullYear().toString();
  }

  public formatDate(date: string | Date | undefined): string {
    if (!date) return '';
    return formatCalendarDate(date, this.isKhmer() ? 'km-KH' : 'en-US', {
      month: 'short',
      year: 'numeric',
    });
  }

  public getCategoryLabel(category: Category | BilingualField | string | null | undefined): string {
    if (!category) return '';
    if (typeof category === 'string') return category;
    if ('name' in category && category.name) {
      return this.isKhmer() && category.name.kh ? category.name.kh : category.name.en || '';
    }
    if ('kh' in category || 'en' in category) {
      const bilingual = category as BilingualField;
      return this.isKhmer() && bilingual.kh ? bilingual.kh : bilingual.en || '';
    }
    return '';
  }

  public getCategoryIcon(catName: string): string {
    const c = (catName || '').toLowerCase();
    if (c.includes('front') || c.includes('ui') || c.includes('web')) return 'pi pi-desktop';
    if (c.includes('back') || c.includes('api') || c.includes('server')) return 'pi pi-server';
    if (c.includes('data') || c.includes('db') || c.includes('sql') || c.includes('mongo')) return 'pi pi-database';
    if (c.includes('cloud') || c.includes('devops') || c.includes('infra') || c.includes('deploy')) return 'pi pi-cloud';
    if (c.includes('tool') || c.includes('git') || c.includes('util') || c.includes('test')) return 'pi pi-wrench';
    if (c.includes('mobile') || c.includes('app') || c.includes('android') || c.includes('ios')) return 'pi pi-mobile';
    return 'pi pi-code';
  }

  public getProjectDescription(project: Project): string {
    if (!project) return '';
    const lang = this.isKhmer() ? 'kh' : 'en';
    const shortDesc = project.shortDescription?.[lang] || project.shortDescription?.en;
    if (shortDesc) return shortDesc;
    const fullDesc = project.fullDescription?.[lang] || project.fullDescription?.en || '';
    return fullDesc.length > 120 ? fullDesc.substring(0, 120) + '...' : fullDesc;
  }

  public getPlatformKey(social: SocialLink): string {
    const p = (social.platform || '').toLowerCase();
    const l = (social.label || '').toLowerCase();
    const u = (social.url || '').toLowerCase();
    if (p === 'telegram' || p.includes('tele') || l.includes('telegram') || u.includes('t.me')) return 'telegram';
    if (p === 'github' || p.includes('git') || l.includes('github') || u.includes('github.com')) return 'github';
    if (p === 'linkedin' || p.includes('link') || l.includes('linkedin') || u.includes('linkedin.com')) return 'linkedin';
    if (p === 'facebook' || p.includes('face') || l.includes('facebook') || u.includes('facebook.com')) return 'facebook';
    if (p === 'twitter' || p === 'x' || p.includes('twit') || l.includes('twitter') || u.includes('x.com') || u.includes('twitter.com')) return 'twitter';
    if (p === 'youtube' || p.includes('yout') || l.includes('youtube') || u.includes('youtube.com')) return 'youtube';
    if (p === 'email' || p.includes('mail') || l.includes('email') || u.includes('mailto:')) return 'email';
    return 'other';
  }

  public scrollToSection(elementId: string): void {
    const el = document.getElementById(elementId);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}
