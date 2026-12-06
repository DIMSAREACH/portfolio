import express, { Application, Request, Response, NextFunction } from 'express';
import path from 'path';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import corsOptions from './config/cors';
import config from './config/environment';
import { globalLimiter } from './middleware/rateLimiter.middleware';
import errorHandler from './middleware/errorHandler.middleware';
import { NotFoundError } from './utils/AppError';
import { morganMiddleware } from './utils/logger';
import { stripMongoOperators } from './utils/sanitize';

import apiRoutes from './routes';
import { getSitemapXml, getRobotsTxt } from './controllers/seo.controller';
import swaggerUi from 'swagger-ui-express';
import swaggerSpec from './config/swagger';

const app: Application = express();

// Trust reverse proxy (Render, Vercel, Cloudflare) for accurate req.ip and rate limiting
app.set('trust proxy', 1);

// 1. Security HTTP Headers (CSP enabled in production; disabled in dev/test for Swagger UI inline assets)
app.use(
  helmet({
    contentSecurityPolicy:
      config.NODE_ENV === 'production'
        ? {
            directives: {
              defaultSrc: ["'none'"],
              baseUri: ["'none'"],
              frameAncestors: ["'none'"],
              formAction: ["'none'"],
              upgradeInsecureRequests: null,
            },
          }
        : false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }),
);

// 2. HTTP Response Compression (SEO-001 / PRD Section 24.2)
app.use(compression());

// 3. CORS with configured origin whitelist and credentials
app.use(cors(corsOptions));

// 3. Request body & cookie parsers with 10MB limit (SEC-013) + NoSQL operator stripping
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use((req: Request, _res: Response, next: NextFunction) => {
  if (req.body && typeof req.body === 'object') {
    stripMongoOperators(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    stripMongoOperators(req.params);
  }
  if (req.query && typeof req.query === 'object') {
    stripMongoOperators(req.query);
  }
  next();
});

// 4. HTTP Request Logger
app.use(morganMiddleware);

// 5. Global API Rate Limiter
app.use(globalLimiter);

// 6. Interactive OpenAPI/Swagger Documentation (disabled in production to avoid schema disclosure)
if (config.NODE_ENV !== 'production') {
  app.get('/api/docs.json', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
  });
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
      customSiteTitle: 'Developer Portfolio API Documentation',
    }),
  );
}

// 6. Cache-Control Headers: never cache live API JSON at browser or CDN so Admin Portal updates appear immediately
// Static uploaded assets under /api/v1/uploads set their own 1-year immutable cache header below.
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  if (req.method === 'GET' && req.originalUrl.startsWith('/api/v1/uploads')) {
    return next();
  }

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// 7. Locally persisted uploaded media (self-hosted fallback when R2/Cloudinary are unconfigured)
app.use(
  '/api/v1/uploads',
  express.static(path.resolve(process.cwd(), 'uploads'), {
    maxAge: '365d',
    immutable: true,
    dotfiles: 'deny',
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  }),
);

// 8. Root SEO Routes & API Routes (/api/v1/*)
app.get('/sitemap.xml', getSitemapXml);
app.get('/robots.txt', getRobotsTxt);
app.use('/api/v1', apiRoutes);

// 7. 404 Handler for undefined routes
app.use((req: Request, _res: Response, next: NextFunction) => {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
});

// 8. Global Error Handler (must be last middleware)
app.use(errorHandler);

export default app;
