import { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { catchAsync } from '../utils/catchAsync';
import { sendSuccess, sendCreated, sendPaginated } from '../utils/apiResponse';
import { NotFoundError, AppError } from '../utils/AppError';
import profileService from '../services/profile.service';
import projectService from '../services/project.service';
import skillService from '../services/skill.service';
import experienceService from '../services/experience.service';
import educationService from '../services/education.service';
import certificationService from '../services/certification.service';
import categoryService from '../services/category.service';
import socialLinkService from '../services/socialLink.service';
import settingsService from '../services/settings.service';
import messageService from '../services/message.service';
import emailService from '../services/email.service';
import logger from '../utils/logger';
import { CategoryType } from '../models/Category';
import { ExperienceType } from '../models/Experience';
import { CertificationType } from '../models/Certification';
import Settings from '../models/Settings';
import Message from '../models/Message';
import config from '../config/environment';

/**
 * 1. GET /api/v1/profile
 * Get public profile details
 */
export const getProfile = catchAsync(async (_req: Request, res: Response) => {
  const profile = await profileService.getProfile();
  if (!profile) {
    throw new NotFoundError('Profile not found');
  }
  return sendSuccess(res, profile, 'Profile retrieved successfully');
});

/**
 * 2. GET /api/v1/projects
 * List published projects with pagination, filters, and search
 */
export const getProjects = catchAsync(async (req: Request, res: Response) => {
  const { page, limit, category, tech, search, featured, sort } = req.query;

  const data = await projectService.getAll({
    page: page ? Number(page) : undefined,
    limit: limit ? Number(limit) : 6,
    status: 'published',
    category: category ? String(category) : undefined,
    tech: tech ? String(tech) : undefined,
    search: search ? String(search) : undefined,
    featured: featured !== undefined ? String(featured) : undefined,
    ...(sort ? { sort: String(sort) } : {}),
  });

  return sendPaginated(res, data.items, data.pagination, 'Projects retrieved successfully');
});

/**
 * 3. GET /api/v1/projects/:slug
 * Get published project by slug and atomically increment viewCount
 */
export const getProjectBySlug = catchAsync(async (req: Request, res: Response) => {
  const slug = req.params.slug as string;
  const project = await projectService.getBySlug(slug, {
    incrementViews: true,
    publishedOnly: true,
  });

  return sendSuccess(res, project, 'Project retrieved successfully');
});

/**
 * 4. GET /api/v1/skills
 * List visible skills
 */
export const getSkills = catchAsync(async (req: Request, res: Response) => {
  const result = await skillService.getAll({
    ...req.query,
    isVisible: true,
  });

  if (Array.isArray(result)) {
    return sendSuccess(res, result, 'Skills retrieved successfully');
  }

  return sendPaginated(res, result.items, result.pagination, 'Skills retrieved successfully');
});

/**
 * 5. GET /api/v1/experiences
 * List experiences with optional type filter
 */
export const getExperiences = catchAsync(async (req: Request, res: Response) => {
  const { type, search, page, limit } = req.query;

  const result = await experienceService.getAll({
    type: type as ExperienceType,
    search: search ? String(search) : undefined,
    page: page ? Number(page) : undefined,
    limit: limit ? Number(limit) : undefined,
  });

  if (Array.isArray(result)) {
    return sendSuccess(res, result, 'Experiences retrieved successfully');
  }

  return sendPaginated(res, result.items, result.pagination, 'Experiences retrieved successfully');
});

/**
 * 6. GET /api/v1/education
 * List education entries
 */
export const getEducation = catchAsync(async (req: Request, res: Response) => {
  const result = await educationService.getAll(req.query);

  if (Array.isArray(result)) {
    return sendSuccess(res, result, 'Education entries retrieved successfully');
  }

  return sendPaginated(res, result.items, result.pagination, 'Education entries retrieved successfully');
});

/**
 * 7. GET /api/v1/certifications
 * List visible certifications with optional type filter
 */
export const getCertifications = catchAsync(async (req: Request, res: Response) => {
  const { type, search, page, limit } = req.query;

  const result = await certificationService.getAll({
    type: type as CertificationType,
    isVisible: true,
    search: search ? String(search) : undefined,
    page: page ? Number(page) : undefined,
    limit: limit ? Number(limit) : undefined,
  });

  if (Array.isArray(result)) {
    return sendSuccess(res, result, 'Certifications retrieved successfully');
  }

  return sendPaginated(res, result.items, result.pagination, 'Certifications retrieved successfully');
});

/**
 * 10. GET /api/v1/categories
 * List categories with optional type filter
 */
export const getCategories = catchAsync(async (req: Request, res: Response) => {
  const { type } = req.query;
  const categories = await categoryService.getAll({
    type: type as CategoryType,
  });

  return sendSuccess(res, categories, 'Categories retrieved successfully');
});

/**
 * 11. GET /api/v1/social-links
 * List visible social links
 */
export const getSocialLinks = catchAsync(async (_req: Request, res: Response) => {
  const socialLinks = await socialLinkService.getAll({
    isVisible: true,
  });

  return sendSuccess(res, socialLinks, 'Social links retrieved successfully');
});

/**
 * 12. GET /api/v1/settings/public
 * Get public subset of settings
 */
export const getPublicSettings = catchAsync(async (_req: Request, res: Response) => {
  const settings = await settingsService.getSettings();

  const hasCv = Boolean(settings.cvFile?.url);
  const publicSettings = {
    siteTitle: settings.siteTitle,
    siteDescription: settings.siteDescription,
    enableCvDownload: Boolean(settings.enableCvDownload && hasCv),
    enableContactForm: settings.enableContactForm,
  };

  return sendSuccess(res, publicSettings, 'Public settings retrieved successfully');
});

/**
 * 12b. GET /api/v1/settings/status
 * Get live site availability status (maintenance mode, feature flags, SEO metadata)
 */
export const getPublicStatus = catchAsync(async (_req: Request, res: Response) => {
  const settings = await settingsService.getSettings();
  const hasCv = Boolean(settings.cvFile?.url);

  return sendSuccess(
    res,
    {
      maintenanceMode: Boolean(settings.maintenanceMode),
      enableCvDownload: Boolean(settings.enableCvDownload && hasCv),
      enableContactForm: settings.enableContactForm !== false,
      siteTitle: settings.siteTitle,
      siteDescription: settings.siteDescription,
    },
    'Site status retrieved successfully',
  );
});

/**
 * 13. POST /api/v1/contact
 * Submit contact form with validation, honeypot protection, persistence, and async email
 */
export const submitContactForm = catchAsync(async (req: Request, res: Response) => {
  if (mongoose.connection.readyState === 1) {
    const settings = await Settings.findOne();
    if (settings && settings.enableContactForm === false) {
      throw new AppError('The contact form is currently disabled.', 403);
    }
  }

  const { name, email, subject, message, honeypot } = req.body;

  // 1. Honeypot check: If honeypot is filled, silently reject by returning fake success
  if (honeypot && typeof honeypot === 'string' && honeypot.trim().length > 0) {
    logger.info('Honeypot triggered on contact form submission, silent rejection', {
      ip: req.ip,
      email,
    });
    return sendCreated(
      res,
      null,
      'Message sent successfully. Thank you for reaching out!',
    );
  }

  // 2. Persist message in database
  const clientIp = req.ip || req.socket.remoteAddress;
  const savedMessage = await messageService.create({
    name,
    email,
    subject,
    message,
    ipAddress: clientIp,
  });

  // 3. Send email notification asynchronously and record delivery outcome
  emailService
    .sendContactNotification(savedMessage)
    .then(async (result) => {
      const emailDeliveryStatus: 'sent' | 'disabled' | 'failed' = result?.success
        ? 'sent'
        : result?.skipped && !result?.error
          ? 'disabled'
          : 'failed';
      const emailDeliveryError =
        emailDeliveryStatus === 'failed'
          ? (result?.error || 'Email delivery failed').slice(0, 500)
          : undefined;

      if (savedMessage?._id && mongoose.connection.readyState === 1) {
        await Message.findByIdAndUpdate(savedMessage._id, {
          emailDeliveryStatus,
          ...(emailDeliveryError ? { emailDeliveryError } : { $unset: { emailDeliveryError: 1 } }),
        });
      }
    })
    .catch(async (err) => {
      const errorMessage = (err as Error).message || 'Email delivery error';
      logger.error('Background contact notification email error', {
        error: errorMessage,
      });
      if (savedMessage?._id && mongoose.connection.readyState === 1) {
        await Message.findByIdAndUpdate(savedMessage._id, {
          emailDeliveryStatus: 'failed',
          emailDeliveryError: errorMessage.slice(0, 500),
        }).catch(() => {});
      }
    });

  // 4. Return success response (201) per PRD Section 12.2
  return sendCreated(
    res,
    null,
    'Message sent successfully. Thank you for reaching out!',
  );
});

/**
 * Resolve a locally persisted upload URL (/api/v1/uploads/...) to an absolute safe disk path
 */
function resolveLocalUploadPath(fileUrl: string): string | null {
  const prefix = '/api/v1/uploads/';
  if (!fileUrl.startsWith(prefix)) return null;
  const uploadsRoot = path.resolve(process.cwd(), 'uploads');
  const fullPath = path.resolve(uploadsRoot, decodeURIComponent(fileUrl.slice(prefix.length)));
  if (!fullPath.startsWith(uploadsRoot + path.sep) || !fs.existsSync(fullPath)) return null;
  return fullPath;
}

function sendLocalPdf(res: Response, fullPath: string, fileName: string, inline: boolean): void {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${inline ? 'inline' : 'attachment'}; filename="${fileName.replace(/"/g, '')}"`,
  );
  res.sendFile(fullPath);
}

function getPrimaryClientUrl(): string {
  const first = (config.CORS_ORIGIN || '').split(',').map((o) => o.trim()).find(Boolean);
  return first || 'http://localhost:4200';
}

/**
 * 14. GET /api/v1/cv/download
 * Stream/redirect to active CV file and atomically increment download count
 */
export const downloadCv = catchAsync(async (req: Request, res: Response) => {
  const isInline = req.query.inline === 'true' || req.query.preview === 'true';
  try {
    const fileUrl = await settingsService.downloadCv();
    if (fileUrl.startsWith('data:')) {
      const matches = fileUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (matches) {
        const mimeType = matches[1];
        const buffer = Buffer.from(matches[2], 'base64');
        res.setHeader('Content-Type', mimeType);
        const disposition = isInline ? 'inline' : 'attachment';
        res.setHeader('Content-Disposition', `${disposition}; filename="Dim_Sareach_CV.pdf"`);
        return res.send(buffer);
      }
    }
    const localPath = resolveLocalUploadPath(fileUrl);
    if (localPath) {
      return sendLocalPdf(res, localPath, 'Dim_Sareach_CV.pdf', isInline);
    }
    return res.redirect(fileUrl);
  } catch (err) {
    if (req.headers.accept?.includes('text/html') && !req.xhr) {
      return res.redirect(`${getPrimaryClientUrl()}/about?cv_unavailable=true`);
    }
    throw err;
  }
});

/**
 * 15. GET /api/v1/cv/preview
 * Stream active CV for in-browser PDF preview without incrementing download count
 */
export const previewCv = catchAsync(async (_req: Request, res: Response) => {
  const settings = await Settings.findOne();
  if (!settings || !settings.cvFile?.url) {
    throw new NotFoundError('CV file is not available for preview');
  }

  const fileUrl = settings.cvFile.url;
  const fileName = settings.cvFile.fileName || 'Dim_Sareach_CV.pdf';

  if (fileUrl.startsWith('data:')) {
    const matches = fileUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (matches) {
      const mimeType = matches[1];
      const buffer = Buffer.from(matches[2], 'base64');
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
      return res.send(buffer);
    }
  }
  const localPath = resolveLocalUploadPath(fileUrl);
  if (localPath) {
    return sendLocalPdf(res, localPath, fileName, true);
  }
  return res.redirect(fileUrl);
});


