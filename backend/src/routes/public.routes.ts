import { Router } from 'express';
import {
  getProfile,
  getProjects,
  getProjectBySlug,
  getSkills,
  getExperiences,
  getEducation,
  getCertifications,
  getCategories,
  getSocialLinks,
  getPublicSettings,
  getPublicStatus,
  submitContactForm,
  downloadCv,
  previewCv,
} from '../controllers/public.controller';
import { contactLimiter } from '../middleware/rateLimiter.middleware';
import { validate } from '../middleware/validate.middleware';
import { contactFormValidator } from '../validators/contact.validator';
import {
  getSitemapXml,
  getRobotsTxt,
  getProjectMetaHtml,
} from '../controllers/seo.controller';

const router = Router();

// Profile
router.get('/profile', getProfile);

// Projects
router.get('/projects', getProjects);
router.get('/projects/:slug', getProjectBySlug);

// Skills
router.get('/skills', getSkills);

// Experiences
router.get('/experiences', getExperiences);

// Education
router.get('/education', getEducation);

// Certifications
router.get('/certifications', getCertifications);

// Categories
router.get('/categories', getCategories);

// Social Links
router.get('/social-links', getSocialLinks);

// Public Settings & Maintenance Status
router.get('/settings/public', getPublicSettings);
router.get('/settings/status', getPublicStatus);

// Contact Form Submission (PUB-003)
router.post(
  '/contact',
  contactLimiter,
  validate(contactFormValidator),
  submitContactForm,
);

// CV Download & Preview (PUB-004)
router.get('/cv/download', downloadCv);
router.get('/cv/preview', previewCv);

// Dynamic SEO & Social Crawler Metadata
router.get('/sitemap.xml', getSitemapXml);
router.get('/robots.txt', getRobotsTxt);
router.get('/seo/projects/:slug', getProjectMetaHtml);

export default router;
