import { ProviderMetadata } from "@/types/providers";

/**
 * Standard registry of external account providers supported in the SkillProof architecture.
 *
 * This modular design ensures that future OAuth handlers, verification adapters,
 * and sync routines can be registered here without modifying the core dashboard shell.
 */
export const SUPPORTED_PROVIDERS: ProviderMetadata[] = [
  {
    id: "github",
    name: "GitHub",
    category: "development",
    description: "Verify open source contributions, production repositories, commit consistency, and peer code reviews.",
    iconName: "Github",
    badgeLabel: "Code & Contributions",
    status: "available",
    evidenceTypes: ["Public Repositories", "Pull Requests", "Commit Activity", "Stars & Forks"],
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    category: "professional",
    description: "Import career history, verified certifications, professional milestones, and peer recommendations.",
    iconName: "Linkedin",
    badgeLabel: "Career & Credentials",
    status: "available",
    evidenceTypes: ["Work Experience", "Official Certifications", "Endorsements"],
  },
  {
    id: "behance",
    name: "Behance",
    category: "design",
    description: "Showcase your creative work",
    iconName: "Palette",
    badgeLabel: "Design & UX",
    status: "available",
    evidenceTypes: ["Design Projects", "Curated Galleries", "Appreciations"],
  },
  {
    id: "dribbble",
    name: "Dribbble",
    category: "design",
    description: "Display visual craft, product animations, iconography, and verified shots.",
    iconName: "Dribbble",
    badgeLabel: "Visual Craft",
    status: "available",
    evidenceTypes: ["Design Shots", "Portfolio Work", "Visual Design", "Creative Work"],
  },
  {
    id: "reddit",
    name: "Reddit",
    category: "community",
    description: "Highlight technical discussions, domain expertise, and karma in developer and engineering subreddits.",
    iconName: "MessageSquare",
    badgeLabel: "Domain Knowledge",
    status: "coming_soon",
    evidenceTypes: ["Technical Solutions", "Subreddit Karma", "Verified Posts"],
  },
  {
    id: "vercel",
    name: "Vercel",
    category: "deployment",
    description: "Validate live production web applications, deployment uptime, and modern web stack implementations.",
    iconName: "Globe",
    badgeLabel: "Live Deployments",
    status: "available",
    evidenceTypes: ["Live Deployment", "Production Project", "Public URL", "Framework"],
  },
];
