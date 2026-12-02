import { Request, Response } from 'express';
import Project from '../models/Project';
import Settings from '../models/Settings';
import Profile from '../models/Profile';
import config from '../config/environment';
import { catchAsync } from '../utils/catchAsync';

interface SitemapRoute {
  path: string;
  changefreq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  priority: string;
}

const STATIC_ROUTES: SitemapRoute[] = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/about', changefreq: 'monthly', priority: '0.8' },
  { path: '/skills', changefreq: 'monthly', priority: '0.8' },
  { path: '/experience', changefreq: 'monthly', priority: '0.8' },
  { path: '/projects', changefreq: 'weekly', priority: '0.9' },
  { path: '/education', changefreq: 'monthly', priority: '0.7' },
  { path: '/achievements', changefreq: 'monthly', priority: '0.7' },
  { path: '/contact', changefreq: 'yearly', priority: '0.8' },
];

export function escapeXml(value: string): string {
  if (!value) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveSiteOrigin(req: Request): string {
  if (config.SITE_URL && /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(config.SITE_URL)) {
    return config.SITE_URL;
  }

  const host = req.get('host');
  if (host && /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(host)) {
    const proto = req.protocol === 'https' ? 'https' : 'http';
    return `${proto}://${host}`;
  }

  const firstCorsOrigin = config.CORS_ORIGIN.split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .find((origin) => origin && origin !== '*' && /^https?:\/\//i.test(origin));

  return firstCorsOrigin || 'http://localhost';
}

function resolveAbsoluteUrl(origin: string, pathOrUrl?: string): string {
  if (!pathOrUrl) return '';
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${origin}${normalizedPath}`;
}

function formatIsoDate(date?: Date | string): string {
  if (!date) return new Date().toISOString().slice(0, 10);
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime())
    ? new Date().toISOString().slice(0, 10)
    : parsed.toISOString().slice(0, 10);
}

/**
 * GET /api/v1/sitemap.xml (and /sitemap.xml)
 * Dynamically generate sitemap XML including all published project slugs
 */
export const getSitemapXml = catchAsync(async (req: Request, res: Response) => {
  const origin = resolveSiteOrigin(req);
  const projects = await Project.find({ status: 'published' })
    .select('slug updatedAt createdAt')
    .sort({ updatedAt: -1 })
    .lean();

  const urlsXml: string[] = STATIC_ROUTES.map(
    (route) => `  <url>
    <loc>${escapeXml(`${origin}${route.path}`)}</loc>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>`,
  );

  for (const project of projects) {
    if (!project.slug) continue;
    const lastmod = formatIsoDate(project.updatedAt || project.createdAt);
    urlsXml.push(`  <url>
    <loc>${escapeXml(`${origin}/projects/${encodeURIComponent(project.slug)}`)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>`);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlsXml.join('\n')}
</urlset>
`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
  res.status(200).send(xml);
});

/**
 * GET /api/v1/robots.txt (and /robots.txt)
 * Serve robots.txt pointing to the active origin's dynamic sitemap
 */
export const getRobotsTxt = (req: Request, res: Response): void => {
  const origin = resolveSiteOrigin(req);
  const body = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /api

Sitemap: ${origin}/sitemap.xml
`;

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
  res.status(200).send(body);
};

/**
 * GET /api/v1/seo/projects/:slug
 * Lightweight HTML meta + JSON-LD snapshot for social link crawlers on /projects/:slug
 */
export const getProjectMetaHtml = catchAsync(async (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim().toLowerCase();
  const origin = resolveSiteOrigin(req);

  const [project, settings, profile] = await Promise.all([
    Project.findOne({ slug, status: 'published' })
      .select('title shortDescription mainImage technologies slug githubUrl liveUrl createdAt updatedAt')
      .lean(),
    Settings.findOne().select('siteTitle').lean(),
    Profile.findOne().select('fullName').lean(),
  ]);

  if (!project) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(404).send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Project Not Found</title>
    <meta name="robots" content="noindex, nofollow" />
  </head>
  <body>Project not found</body>
</html>`);
    return;
  }

  const authorName = profile?.fullName?.en || 'Dim Sareach';
  const siteBrand = settings?.siteTitle?.en || `${authorName} Portfolio`;
  const titleText = project.title?.en || project.title?.kh || project.slug;
  const fullTitle = `${titleText} | ${siteBrand}`;
  const descriptionText =
    project.shortDescription?.en ||
    project.shortDescription?.kh ||
    `Explore ${titleText} by ${authorName}.`;
  const canonicalUrl = `${origin}/projects/${encodeURIComponent(project.slug)}`;
  const imageUrl =
    resolveAbsoluteUrl(origin, project.mainImage) ||
    resolveAbsoluteUrl(origin, '/favicon-512x512.png');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: titleText,
    description: descriptionText,
    url: canonicalUrl,
    image: imageUrl,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Web',
    author: {
      '@type': 'Person',
      name: authorName,
      url: origin,
    },
    ...(project.technologies?.length ? { keywords: project.technologies.join(', ') } : {}),
    ...(project.githubUrl ? { codeRepository: project.githubUrl } : {}),
    ...(project.liveUrl ? { sameAs: project.liveUrl } : {}),
    datePublished: project.createdAt ? new Date(project.createdAt).toISOString() : undefined,
    dateModified: project.updatedAt ? new Date(project.updatedAt).toISOString() : undefined,
  };

  const safeJsonLd = JSON.stringify(jsonLd).replace(/</g, '\\u003c');

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${escapeXml(fullTitle)}</title>
    <meta name="description" content="${escapeXml(descriptionText)}" />
    <meta name="author" content="${escapeXml(authorName)}" />
    ${project.technologies?.length ? `<meta name="keywords" content="${escapeXml(project.technologies.join(', '))}" />` : ''}
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="${escapeXml(canonicalUrl)}" />
    <meta property="og:site_name" content="${escapeXml(siteBrand)}" />
    <meta property="og:type" content="article" />
    <meta property="og:url" content="${escapeXml(canonicalUrl)}" />
    <meta property="og:title" content="${escapeXml(fullTitle)}" />
    <meta property="og:description" content="${escapeXml(descriptionText)}" />
    <meta property="og:image" content="${escapeXml(imageUrl)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:url" content="${escapeXml(canonicalUrl)}" />
    <meta name="twitter:title" content="${escapeXml(fullTitle)}" />
    <meta name="twitter:description" content="${escapeXml(descriptionText)}" />
    <meta name="twitter:image" content="${escapeXml(imageUrl)}" />
    <script type="application/ld+json">${safeJsonLd}</script>
  </head>
  <body>
    <main>
      <h1>${escapeXml(titleText)}</h1>
      <p>${escapeXml(descriptionText)}</p>
      <a href="${escapeXml(canonicalUrl)}">View Project</a>
    </main>
  </body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
  res.status(200).send(html);
});
