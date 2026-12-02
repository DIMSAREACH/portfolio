import Project from '../models/Project';
import Message, { IMessage } from '../models/Message';
import Skill from '../models/Skill';
import Experience from '../models/Experience';
import Settings from '../models/Settings';
import { BilingualField } from '../types';

export interface TopViewedProject {
  _id: string;
  title: BilingualField;
  slug: string;
  viewCount: number;
  status: string;
}

export interface DashboardStats {
  totalProjects: number;
  publishedProjects: number;
  draftProjects: number;
  unreadMessages: number;
  totalMessages: number;
  totalSkills: number;
  totalExperiences: number;
  cvDownloads: number;
  totalProjectViews: number;
  topProjects?: TopViewedProject[];
  recentMessages?: IMessage[];
}

export class DashboardService {
  /**
   * Aggregate real counts and engagement analytics across all primary collections
   */
  async getStats(): Promise<DashboardStats> {
    const [
      totalProjects,
      publishedProjects,
      draftProjects,
      unreadMessages,
      totalMessages,
      totalSkills,
      totalExperiences,
      settings,
      recentMessages,
      viewAggregate,
      topProjects,
    ] = await Promise.all([
      Project.countDocuments(),
      Project.countDocuments({ status: 'published' }),
      Project.countDocuments({ status: 'draft' }),
      Message.countDocuments({ isRead: false }),
      Message.countDocuments(),
      Skill.countDocuments(),
      Experience.countDocuments(),
      Settings.findOne().select('cvDownloadCount'),
      Message.find({ isRead: false }).sort({ createdAt: -1 }).limit(5),
      Project.aggregate<{ totalViews: number }>([
        { $group: { _id: null, totalViews: { $sum: '$viewCount' } } },
      ]),
      Project.find({ status: 'published' })
        .select('title slug viewCount status')
        .sort({ viewCount: -1 })
        .limit(5)
        .lean(),
    ]);

    return {
      totalProjects,
      publishedProjects,
      draftProjects,
      unreadMessages,
      totalMessages,
      totalSkills,
      totalExperiences,
      cvDownloads: settings?.cvDownloadCount ?? 0,
      totalProjectViews: viewAggregate?.[0]?.totalViews ?? 0,
      topProjects: topProjects as unknown as TopViewedProject[],
      recentMessages,
    };
  }
}

export const dashboardService = new DashboardService();
export default dashboardService;
