/**
 * Generalized Provider Types for SkillProof External Accounts
 *
 * Designed to support future modular integrations:
 * - GitHub (Repositories, Commits, PRs, Stars)
 * - LinkedIn (Experience, Certifications, Endorsements)
 * - Behance (Design Portfolios, Project Views, Appreciations)
 * - Dribbble (Shots, Likes, Buckets)
 * - Reddit (Technical Subreddit Contributions, Karma)
 * - Vercel (Deployed Applications, Production Projects)
 */

export type ProviderId = 
  | "github"
  | "linkedin"
  | "behance"
  | "dribbble"
  | "reddit"
  | "vercel";

export type ProviderCategory = 
  | "development"
  | "design"
  | "community"
  | "deployment"
  | "professional";

export type ProviderStatus = 
  | "available"
  | "coming_soon"
  | "maintenance";

export type ConnectionState = 
  | "unconnected"
  | "pending"
  | "connected"
  | "error";

export interface ProviderMetadata {
  id: ProviderId;
  name: string;
  category: ProviderCategory;
  description: string;
  iconName: string;
  badgeLabel: string;
  status: ProviderStatus;
  evidenceTypes: string[];
  docUrl?: string;
}

export interface ConnectedAccountRecord {
  id: string;
  userId: string;
  providerId: ProviderId;
  providerUsername?: string;
  providerAccountId?: string;
  connectedAt?: string;
  lastSyncedAt?: string;
  state: ConnectionState;
  metadata?: Record<string, unknown>;
}
