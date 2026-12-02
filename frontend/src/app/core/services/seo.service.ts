import { Injectable, inject } from '@angular/core';
import { Title, Meta } from '@angular/platform-browser';
import { DOCUMENT } from '@angular/common';

export interface SeoConfig {
  title?: string;
  description?: string;
  keywords?: string;
  image?: string;
  url?: string;
  type?: 'website' | 'article';
  author?: string;
  publishedTime?: string;
  robots?: string;
}

@Injectable({
  providedIn: 'root',
})
export class SeoService {
  private titleService = inject(Title);
  private metaService = inject(Meta);
  private document = inject(DOCUMENT);

  readonly defaultTitle = 'Dim Sareach | Full Stack Developer & Software Engineer';
  readonly defaultDescription =
    'Portfolio of Dim Sareach, a Full Stack Developer specializing in modern web applications, Angular, TypeScript, Node.js, and cloud architecture.';
  readonly defaultImage = '/favicon-512x512.png';
  readonly siteName = 'Dim Sareach Portfolio';

  private configuredSiteTitle?: string;
  private configuredSiteDescription?: string;

  /**
   * Resolve a relative path to an absolute URL using the active document origin
   */
  resolveAbsoluteUrl(pathOrUrl: string): string {
    if (!pathOrUrl) return '';
    if (/^https?:\/\//i.test(pathOrUrl)) {
      return pathOrUrl;
    }
    const origin = this.document?.location?.origin;
    if (!origin || origin === 'null') {
      return pathOrUrl;
    }
    const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
    return `${origin}${normalizedPath}`;
  }

  private getCleanCurrentUrl(): string {
    const loc = this.document?.location;
    if (!loc) return '';
    if (loc.origin && loc.origin !== 'null') {
      return `${loc.origin}${loc.pathname}`;
    }
    return loc.href || '';
  }

  /**
   * Apply live SEO defaults loaded from Admin System Settings
   */
  applySiteSettings(siteTitle?: string, siteDescription?: string): void {
    this.configuredSiteTitle = siteTitle?.trim() || undefined;
    this.configuredSiteDescription = siteDescription?.trim() || undefined;
  }

  /**
   * Update full SEO metadata for a route or dynamic entity
   */
  updateMetaTags(config: SeoConfig = {}): void {
    const baseTitle = this.configuredSiteTitle || this.defaultTitle;
    const baseDescription = this.configuredSiteDescription || this.defaultDescription;
    const siteBrand = this.configuredSiteTitle ? this.configuredSiteTitle.split('|').pop()?.trim() || this.configuredSiteTitle : 'Dim Sareach';
    const fullTitle = config.title
      ? `${config.title} | ${siteBrand}`
      : baseTitle;
    const description = config.description || baseDescription;
    const rawImage = config.image || this.defaultImage;
    const image = rawImage ? this.resolveAbsoluteUrl(rawImage) : '';
    const type = config.type || 'website';
    const currentUrl = config.url || this.getCleanCurrentUrl();

    // 1. Standard HTML metadata
    this.titleService.setTitle(fullTitle);
    this.metaService.updateTag({ name: 'description', content: description });
    if (config.keywords) {
      this.metaService.updateTag({ name: 'keywords', content: config.keywords });
    }
    this.metaService.updateTag({
      name: 'author',
      content: config.author || 'Dim Sareach',
    });
    this.metaService.updateTag({
      name: 'robots',
      content: config.robots || 'index, follow',
    });

    // 2. Open Graph metadata
    this.metaService.updateTag({ property: 'og:site_name', content: this.configuredSiteTitle || this.siteName });
    this.metaService.updateTag({ property: 'og:title', content: fullTitle });
    this.metaService.updateTag({ property: 'og:description', content: description });
    this.metaService.updateTag({ property: 'og:type', content: type });
    if (image) {
      this.metaService.updateTag({ property: 'og:image', content: image });
    }
    if (currentUrl) {
      this.metaService.updateTag({ property: 'og:url', content: currentUrl });
    }
    if (config.publishedTime) {
      this.metaService.updateTag({
        property: 'article:published_time',
        content: config.publishedTime,
      });
    }

    // 3. Twitter Card metadata
    this.metaService.updateTag({
      name: 'twitter:card',
      content: 'summary_large_image',
    });
    this.metaService.updateTag({ name: 'twitter:title', content: fullTitle });
    this.metaService.updateTag({
      name: 'twitter:description',
      content: description,
    });
    if (image) {
      this.metaService.updateTag({ name: 'twitter:image', content: image });
    }

    // 4. Canonical link
    this.setCanonicalUrl(currentUrl);
  }

  /**
   * Set or update canonical URL link tag
   */
  setCanonicalUrl(url?: string): void {
    if (!url && this.document?.location) {
      url = `${this.document.location.origin}${this.document.location.pathname}`;
    }
    if (!url || !this.document) return;

    let link: HTMLLinkElement | null = this.document.querySelector("link[rel='canonical']");
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.appendChild(link);
    }
    link.setAttribute('href', url);
  }

  /**
   * Helper to set index/noindex robots
   */
  setNoIndex(): void {
    this.metaService.updateTag({
      name: 'robots',
      content: 'noindex, nofollow',
    });
  }

  /**
   * Inject or update a JSON-LD structured data script tag in document head
   */
  setStructuredData(
    schema: Record<string, unknown> | Record<string, unknown>[],
    id = 'seo-structured-data',
  ): void {
    if (!this.document?.head) return;

    let script = this.document.getElementById(id) as HTMLScriptElement | null;
    if (!script) {
      script = this.document.createElement('script');
      script.type = 'application/ld+json';
      script.id = id;
      this.document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(schema);
  }

  /**
   * Remove a previously injected JSON-LD structured data script tag
   */
  removeStructuredData(id = 'seo-structured-data'): void {
    if (!this.document) return;
    const script = this.document.getElementById(id);
    if (script) {
      script.remove();
    }
  }
}
