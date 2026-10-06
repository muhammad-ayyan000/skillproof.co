import { LucideIcon } from "lucide-react";

export interface NavItem {
  title: string;
  href: string;
  iconName: string;
  badge?: string | number;
  description?: string;
  exact?: boolean;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export interface UserProfileSummary {
  name: string;
  email: string;
  avatarUrl?: string;
  role?: string;
  verifiedSkillsCount: number;
}
