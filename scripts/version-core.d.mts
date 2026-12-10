export interface ParsedVersion {
  major: number;
  minor: number;
  patch: number;
  raw: string;
}

export type BumpLevel = 'keep' | 'patch' | 'minor' | 'major';

export interface ParsedCommit {
  type: string;
  scope: string | null;
  description: string;
  breaking: boolean;
  raw: string;
}

export interface VersionOption {
  level: BumpLevel;
  version: string;
  label: string;
}

export interface VersionSuggestion {
  currentVersion: string;
  isPreLaunch: boolean;
  recommendedLevel: BumpLevel;
  recommendedVersion: string;
  reason: string;
  counts: {
    total: number;
    breaking: number;
    feat: number;
    fix: number;
    perf: number;
    other: number;
  };
  options: VersionOption[];
  changelogSections: Record<string, string[]>;
}

export function parseVersion(raw: string): ParsedVersion;
export function isValidExtensionVersion(raw: string): boolean;
export function compareVersions(a: string, b: string): -1 | 0 | 1;
export function bumpVersion(current: string, level: BumpLevel): string;
export function parseConventionalCommit(subject: string, body?: string): ParsedCommit;
export function buildChangelogSections(
  parsedCommits: Array<Pick<ParsedCommit, 'type' | 'scope' | 'description' | 'breaking'>>,
): Record<string, string[]>;
export function suggestNextVersion(
  currentVersion: string,
  commits: Array<{ subject: string; body?: string }>,
): VersionSuggestion;
export function formatChangelogSections(sections: Record<string, string[]>): string;
export function updateChangelogContent(
  existingContent: string,
  targetVersion: string,
  dateStr: string,
  fallbackSections?: Record<string, string[]>,
): string;
