import { NavItem, NavSection } from "@/types/navigation";

export const DASHBOARD_MAIN_NAV: NavItem[] = [
  {
    title: "Overview",
    href: "/dashboard",
    iconName: "LayoutDashboard",
    description: "Summary of verified skills and activity",
    exact: true,
  },
  {
    title: "Skills",
    href: "/dashboard/skills",
    iconName: "Sparkles",
    description: "Skill inventory, categories, and verification status",
  },
  {
    title: "Assessments",
    href: "/dashboard/assessments",
    iconName: "FileCheck2",
    description: "Practical coding and skill assessment challenges",
  },
  {
    title: "Evidence",
    href: "/dashboard/evidence",
    iconName: "FolderGit2",
    description: "Artifacts, links, repositories, and proof submissions",
  },
  {
    title: "Connected Accounts",
    href: "/dashboard/connected-accounts",
    iconName: "Link2",
    description: "External platforms and profile integrations",
  },
  {
    title: "Certificates",
    href: "/dashboard/certificates",
    iconName: "Award",
    description: "Cryptographically verifiable credentials and badges",
  },
];

export const DASHBOARD_SECONDARY_NAV: NavItem[] = [
  {
    title: "Profile",
    href: "/dashboard/profile",
    iconName: "User",
    description: "Public verification profile and portfolio view",
  },
  {
    title: "Settings",
    href: "/dashboard/settings",
    iconName: "Settings",
    description: "Account credentials, notifications, and security",
  },
];

export const DASHBOARD_NAV_SECTIONS: NavSection[] = [
  {
    title: "Verification Hub",
    items: DASHBOARD_MAIN_NAV,
  },
  {
    title: "Preferences",
    items: DASHBOARD_SECONDARY_NAV,
  },
];
