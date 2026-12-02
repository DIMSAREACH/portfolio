import mongoose from 'mongoose';
import path from 'path';
import Profile, { IProfile } from '../models/Profile';
import User from '../models/User';
import cloudinaryService from './cloudinary.service';
import r2Service from './r2.service';
import logger from '../utils/logger';
import { BilingualField, BilingualArrayField } from '../types';
import { optimizeImageBuffer } from '../utils/imageOptimizer';
import { extractPublicId, deleteAssetByUrl } from '../utils/storageCleanup';

export { extractPublicId };

export interface UploadedProfileFiles {
  profileImage?: Express.Multer.File[];
  aboutImage?: Express.Multer.File[];
}

export interface UpsertProfileDto {
  fullName?: BilingualField;
  title?: BilingualField;
  introduction?: BilingualField;
  about?: BilingualField;
  professionalSummary?: BilingualField;
  careerInterests?: BilingualField;
  background?: BilingualField;
  strengths?: BilingualArrayField;
  goals?: BilingualField;
  profileImage?: string;
  aboutImage?: string;
  email?: string;
  phone?: string;
  location?: BilingualField;
}

async function uploadProfileImageBuffer(
  file: Express.Multer.File,
  prefix: string,
): Promise<string> {
  if (r2Service.isAvailable()) {
    const optimized = await optimizeImageBuffer(file.buffer);
    const buffer = optimized.buffer;
    const ext = optimized.optimized ? '.webp' : path.extname(file.originalname) || '.jpg';
    const mime = optimized.optimized ? 'image/webp' : file.mimetype;
    const uploadRes = await r2Service.uploadBuffer(
      buffer,
      'portfolio/profile',
      `${prefix}${ext}`,
      mime,
    );
    return uploadRes.url;
  }
  const uploadResult = await cloudinaryService.uploadImage(
    file.buffer,
    'portfolio/profile',
  );
  return uploadResult.secureUrl;
}

function parseBilingualField(val: unknown): BilingualField | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return { en: val, kh: val };
    }
  }
  return val as BilingualField;
}

export class ProfileService {
  /**
   * Get current profile (or null if none exists)
   */
  async getProfile(): Promise<IProfile | null> {
    return await Profile.findOne();
  }

  /**
   * Upsert profile (create if not found, otherwise update existing)
   */
  async upsertProfile(
    data: UpsertProfileDto,
    files?: UploadedProfileFiles,
  ): Promise<IProfile> {
    let profile = await Profile.findOne();

    // Handle profileImage upload
    if (files?.profileImage?.[0]) {
      const newUrl = await uploadProfileImageBuffer(files.profileImage[0], 'avatar');
      if (profile?.profileImage && profile.profileImage !== newUrl) {
        await deleteAssetByUrl(profile.profileImage);
      }
      data.profileImage = newUrl;
    }

    // Handle aboutImage upload
    if (files?.aboutImage?.[0]) {
      const newUrl = await uploadProfileImageBuffer(files.aboutImage[0], 'about');
      if (profile?.aboutImage && profile.aboutImage !== newUrl) {
        await deleteAssetByUrl(profile.aboutImage);
      }
      data.aboutImage = newUrl;
    }

    const fullName = parseBilingualField(data.fullName);
    const title = parseBilingualField(data.title);
    const introduction = parseBilingualField(data.introduction);
    const about = parseBilingualField(data.about);
    const location = parseBilingualField(data.location);
    const professionalSummary = parseBilingualField(data.professionalSummary);
    const careerInterests = parseBilingualField(data.careerInterests);
    const background = parseBilingualField(data.background);
    const goals = parseBilingualField(data.goals);

    if (profile) {
      // Update existing profile
      if (fullName) {
        profile.fullName = {
          en: fullName.en ?? profile.fullName.en,
          kh: fullName.kh ?? profile.fullName.kh,
        };
      }
      if (title) {
        profile.title = {
          en: title.en ?? profile.title.en,
          kh: title.kh ?? profile.title.kh,
        };
      }
      if (introduction) {
        profile.introduction = {
          en: introduction.en ?? profile.introduction.en,
          kh: introduction.kh ?? profile.introduction.kh,
        };
      }
      if (about) {
        profile.about = {
          en: about.en ?? profile.about.en,
          kh: about.kh ?? profile.about.kh,
        };
      }
      if (professionalSummary !== undefined) {
        profile.professionalSummary = professionalSummary;
      }
      if (careerInterests !== undefined) {
        profile.careerInterests = careerInterests;
      }
      if (background !== undefined) {
        profile.background = background;
      }
      if (data.strengths !== undefined) {
        profile.strengths = data.strengths;
      }
      if (goals !== undefined) {
        profile.goals = goals;
      }
      if (location !== undefined) {
        profile.location = location;
      }
      if (data.email !== undefined) {
        profile.email = data.email;
      }
      if (data.phone !== undefined) {
        profile.phone = data.phone;
      }
      if (data.profileImage !== undefined) {
        if (profile.profileImage && profile.profileImage !== data.profileImage) {
          await deleteAssetByUrl(profile.profileImage);
        }
        profile.profileImage = data.profileImage;
      }
      if (data.aboutImage !== undefined) {
        if (profile.aboutImage && profile.aboutImage !== data.aboutImage) {
          await deleteAssetByUrl(profile.aboutImage);
        }
        profile.aboutImage = data.aboutImage;
      }

      const saved = await profile.save();
      await this.syncUserAvatarAndName(saved);
      return saved;
    }

    // Create new profile if none exists
    const newProfileData: Record<string, unknown> = { ...data };
    if (fullName) newProfileData.fullName = fullName;
    if (title) newProfileData.title = title;
    if (introduction) newProfileData.introduction = introduction;
    if (about) newProfileData.about = about;
    if (location) newProfileData.location = location;
    if (professionalSummary) newProfileData.professionalSummary = professionalSummary;
    if (careerInterests) newProfileData.careerInterests = careerInterests;
    if (background) newProfileData.background = background;
    if (goals) newProfileData.goals = goals;

    profile = new Profile(newProfileData);
    const saved = await profile.save();
    await this.syncUserAvatarAndName(saved);
    return saved;
  }

  private async syncUserAvatarAndName(profile: IProfile): Promise<void> {
    try {
      if (mongoose.connection.readyState !== 1) {
        return;
      }
      const updates: Record<string, unknown> = {};
      if (profile.profileImage) {
        updates.avatar = profile.profileImage;
      }
      if (profile.fullName?.en) {
        updates.fullName = profile.fullName.en;
      }
      if (Object.keys(updates).length > 0) {
        await User.updateMany({ role: 'admin' }, { $set: updates }).exec();
      }
    } catch (err) {
      logger.warn('Failed to synchronize profile avatar to User accounts:', err);
    }
  }
}

export const profileService = new ProfileService();
export default profileService;
