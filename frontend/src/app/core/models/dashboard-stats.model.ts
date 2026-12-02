import { BilingualField } from './api-response.model';
import { Message } from './message.model';

export interface TopViewedProject {
  _id: string;
  title: BilingualField;
  slug: string;
  viewCount: number;
  status: string;
}

/**
 * Dashboard Statistics Model
 * Aligned with PRD Section 9.2
 */
export interface DashboardStats {
  totalProjects: number;
  publishedProjects: number;
  draftProjects: number;
  unreadMessages: number;
  totalMessages: number;
  totalSkills: number;
  totalExperiences: number;
  cvDownloads: number;
  totalProjectViews?: number;
  topProjects?: TopViewedProject[];
  recentMessages?: Message[];
}
