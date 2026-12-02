import request from 'supertest';
import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import app from '../../src/app';
import Project from '../../src/models/Project';
import Settings from '../../src/models/Settings';
import Profile from '../../src/models/Profile';

describe('Dynamic SEO Integration Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('GET /api/v1/sitemap.xml & /sitemap.xml', () => {
    it('should return valid XML including static routes and published project slugs', async () => {
      const leanMock = jest.fn<() => Promise<unknown[]>>().mockResolvedValue([
        {
          slug: 'ai-traffic-monitor',
          updatedAt: new Date('2026-11-01T10:00:00Z'),
        },
        {
          slug: 'portfolio-v2',
          createdAt: new Date('2026-10-15T10:00:00Z'),
        },
      ]);
      const sortMock = jest.fn().mockReturnValue({ lean: leanMock });
      const selectMock = jest.fn().mockReturnValue({ sort: sortMock });
      jest.spyOn(Project, 'find').mockReturnValue({ select: selectMock } as any);

      const res = await request(app).get('/api/v1/sitemap.xml').set('Host', 'portfolio.test');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/xml');
      expect(res.text).toContain('http://portfolio.test/');
      expect(res.text).toContain('http://portfolio.test/projects');
      expect(res.text).toContain('<loc>http://portfolio.test/projects/ai-traffic-monitor</loc>');
      expect(res.text).toContain('<lastmod>2026-11-01</lastmod>');
      expect(res.text).toContain('<loc>http://portfolio.test/projects/portfolio-v2</loc>');
      expect(res.text).toContain('<lastmod>2026-10-15</lastmod>');
      expect(Project.find).toHaveBeenCalledWith({ status: 'published' });

      const rootRes = await request(app).get('/sitemap.xml').set('Host', 'portfolio.test');
      expect(rootRes.status).toBe(200);
      expect(rootRes.text).toContain('ai-traffic-monitor');
    });
  });

  describe('GET /api/v1/robots.txt & /robots.txt', () => {
    it('should return robots directives with dynamic Sitemap URL', async () => {
      const res = await request(app).get('/api/v1/robots.txt').set('Host', 'portfolio.test');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/plain');
      expect(res.text).toContain('Disallow: /admin');
      expect(res.text).toContain('Sitemap: http://portfolio.test/sitemap.xml');

      const rootRes = await request(app).get('/robots.txt').set('Host', 'portfolio.test');
      expect(rootRes.status).toBe(200);
      expect(rootRes.text).toContain('Sitemap: http://portfolio.test/sitemap.xml');
    });
  });

  describe('GET /api/v1/seo/projects/:slug', () => {
    it('should return crawler HTML with Open Graph, Twitter Card, and escaped JSON-LD', async () => {
      jest.spyOn(Project, 'findOne').mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn<() => Promise<unknown>>().mockResolvedValue({
            slug: 'ai-traffic',
            title: { en: 'AI Traffic <System>' },
            shortDescription: { en: 'Real-time analytics & detection' },
            mainImage: '/api/v1/uploads/portfolio/projects/cover.webp',
            technologies: ['Angular', 'TypeScript'],
            githubUrl: 'https://github.com/example/ai-traffic',
            createdAt: new Date('2026-10-01T00:00:00Z'),
            updatedAt: new Date('2026-11-01T00:00:00Z'),
          }),
        }),
      } as any);
      jest.spyOn(Settings, 'findOne').mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn<() => Promise<unknown>>().mockResolvedValue({ siteTitle: { en: 'Dim Sareach Portfolio' } }),
        }),
      } as any);
      jest.spyOn(Profile, 'findOne').mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn<() => Promise<unknown>>().mockResolvedValue({ fullName: { en: 'Dim Sareach' } }),
        }),
      } as any);

      const res = await request(app)
        .get('/api/v1/seo/projects/ai-traffic')
        .set('Host', 'portfolio.test');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/html');
      expect(res.text).toContain('<title>AI Traffic &lt;System&gt; | Dim Sareach Portfolio</title>');
      expect(res.text).toContain(
        '<meta property="og:image" content="http://portfolio.test/api/v1/uploads/portfolio/projects/cover.webp" />',
      );
      expect(res.text).toContain('<meta property="og:type" content="article" />');
      expect(res.text).toContain('<script type="application/ld+json">');
      expect(res.text).toContain('"@type":"SoftwareApplication"');
    });

    it('should return 404 with noindex when published project does not exist', async () => {
      jest.spyOn(Project, 'findOne').mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn<() => Promise<unknown>>().mockResolvedValue(null),
        }),
      } as any);
      jest.spyOn(Settings, 'findOne').mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn<() => Promise<unknown>>().mockResolvedValue(null),
        }),
      } as any);
      jest.spyOn(Profile, 'findOne').mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn<() => Promise<unknown>>().mockResolvedValue(null),
        }),
      } as any);

      const res = await request(app).get('/api/v1/seo/projects/missing-slug');

      expect(res.status).toBe(404);
      expect(res.text).toContain('noindex, nofollow');
    });
  });
});
