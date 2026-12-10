/**
 * Pure SemVer 2.0.0 + Chromium MV3 version management helpers.
 * Referenced by scripts/version.mjs and tested by tests/scripts/version-core.test.ts.
 */

const MV3_MAX_SEGMENT = 65535;
const SEMVER_THREE_PART_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const CONVENTIONAL_HEADER_RE =
  /^(?<type>[a-z]+)(?:\((?<scope>[^)]+)\))?(?<bang>!)?:\s+(?<description>.+)$/;

/**
 * Parse and validate a 3-segment SemVer version that also satisfies Chromium MV3 manifest rules.
 * @param {string} raw
 * @returns {{ major: number, minor: number, patch: number, raw: string }}
 */
export function parseVersion(raw) {
  if (typeof raw !== 'string') {
    throw new Error(`Version must be a string, received: ${typeof raw}`);
  }
  const trimmed = raw.trim().replace(/^v/, '');
  const match = SEMVER_THREE_PART_RE.exec(trimmed);
  if (!match) {
    throw new Error(
      `Invalid version "${raw}". Expected strict MAJOR.MINOR.PATCH (no leading zeros, no prerelease suffix for Chromium MV3 manifest compatibility).`,
    );
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);

  if (major === 0 && minor === 0 && patch === 0) {
    throw new Error('Version "0.0.0" is not allowed by Chromium MV3 manifest rules.');
  }
  for (const [name, value] of [
    ['major', major],
    ['minor', minor],
    ['patch', patch],
  ]) {
    if (value < 0 || value > MV3_MAX_SEGMENT) {
      throw new Error(
        `Version ${name} segment (${value}) exceeds Chromium MV3 maximum (${MV3_MAX_SEGMENT}).`,
      );
    }
  }
  return { major, minor, patch, raw: `${major}.${minor}.${patch}` };
}

/**
 * @param {string} raw
 * @returns {boolean}
 */
export function isValidExtensionVersion(raw) {
  try {
    parseVersion(raw);
    return true;
  } catch {
    return false;
  }
}

/**
 * Compare two valid version strings.
 * @param {string} a
 * @param {string} b
 * @returns {-1 | 0 | 1}
 */
export function compareVersions(a, b) {
  const va = parseVersion(a);
  const vb = parseVersion(b);
  if (va.major !== vb.major) return va.major > vb.major ? 1 : -1;
  if (va.minor !== vb.minor) return va.minor > vb.minor ? 1 : -1;
  if (va.patch !== vb.patch) return va.patch > vb.patch ? 1 : -1;
  return 0;
}

/**
 * Compute next version given a bump level.
 * @param {string} current
 * @param {'keep' | 'patch' | 'minor' | 'major'} level
 * @returns {string}
 */
export function bumpVersion(current, level) {
  const { major, minor, patch, raw } = parseVersion(current);
  switch (level) {
    case 'keep':
      return raw;
    case 'patch':
      return parseVersion(`${major}.${minor}.${patch + 1}`).raw;
    case 'minor':
      return parseVersion(`${major}.${minor + 1}.0`).raw;
    case 'major':
      return parseVersion(`${major + 1}.0.0`).raw;
    default:
      throw new Error(`Unsupported bump level: ${String(level)}`);
  }
}

/**
 * Parse a Conventional Commit subject + optional body.
 * @param {string} subject
 * @param {string} [body]
 */
export function parseConventionalCommit(subject, body = '') {
  const cleanSubject = (subject || '').trim();
  const match = CONVENTIONAL_HEADER_RE.exec(cleanSubject);
  const hasBreakingFooter = /^BREAKING[ -]CHANGE:/m.test(body || '');
  if (!match || !match.groups) {
    return {
      type: 'other',
      scope: null,
      description: cleanSubject,
      breaking: hasBreakingFooter,
      raw: cleanSubject,
    };
  }
  return {
    type: match.groups.type,
    scope: match.groups.scope ?? null,
    description: match.groups.description.trim(),
    breaking: Boolean(match.groups.bang) || hasBreakingFooter,
    raw: cleanSubject,
  };
}

/**
 * Group parsed commits into Keep a Changelog sections.
 * @param {Array<{ type: string, scope: string | null, description: string, breaking: boolean }>} parsedCommits
 */
export function buildChangelogSections(parsedCommits) {
  const sections = {
    Added: [],
    Changed: [],
    Fixed: [],
    'Docs & CI': [],
  };

  for (const commit of parsedCommits) {
    if (commit.type === 'merge') continue;
    const prefix = commit.scope ? `**${commit.scope}**: ` : '';
    const line = `${prefix}${commit.description}`;
    if (commit.breaking) {
      sections.Changed.push(`[BREAKING] ${line}`);
    } else if (commit.type === 'feat') {
      sections.Added.push(line);
    } else if (commit.type === 'fix') {
      sections.Fixed.push(line);
    } else if (commit.type === 'perf' || commit.type === 'refactor') {
      sections.Changed.push(line);
    } else {
      sections['Docs & CI'].push(line);
    }
  }
  return sections;
}

/**
 * Suggest the next semantic version based on current version and Conventional Commits.
 * Pre-launch (0.x.y) defaults to PATCH small-increment iterations for breaking/feat/fix/perf
 * (never auto-recommends 1.0.0; MINOR is kept as an optional milestone choice); docs/chore/ci -> keep.
 *
 * @param {string} currentVersion
 * @param {Array<{ subject: string, body?: string }>} commits
 */
export function suggestNextVersion(currentVersion, commits) {
  const current = parseVersion(currentVersion);
  const isPreLaunch = current.major === 0;
  const parsed = commits
    .map((c) => parseConventionalCommit(c.subject, c.body ?? ''))
    .filter((c) => c.type !== 'merge' && c.raw.length > 0);

  const counts = {
    total: parsed.length,
    breaking: 0,
    feat: 0,
    fix: 0,
    perf: 0,
    other: 0,
  };

  for (const c of parsed) {
    if (c.breaking) counts.breaking += 1;
    if (c.type === 'feat') counts.feat += 1;
    else if (c.type === 'fix') counts.fix += 1;
    else if (c.type === 'perf') counts.perf += 1;
    else counts.other += 1;
  }

  /** @type {'keep' | 'patch' | 'minor' | 'major'} */
  let recommendedLevel = 'keep';
  let reason = '仅包含文档、工程配置或无实质发版变更，默认建议保持当前版本号。';

  if (counts.breaking > 0) {
    if (isPreLaunch) {
      recommendedLevel = 'patch';
      reason =
        '检测到破坏性变更（BREAKING CHANGE）；项目处于 0.x.y 预发布阶段，默认按 PATCH 小版本迭代推进（如需里程碑升版可手动改选 MINOR，不自动升至 1.0.0）。';
    } else {
      recommendedLevel = 'major';
      reason = '检测到破坏性变更（BREAKING CHANGE），按 SemVer 2.0.0 建议递增 MAJOR。';
    }
  } else if (counts.feat > 0) {
    if (isPreLaunch) {
      recommendedLevel = 'patch';
      reason = `检测到 ${counts.feat} 项 feat 新增功能；项目处于 0.x.y 预发布阶段，默认按 PATCH 小版本迭代推进（如需里程碑升版可手动改选 MINOR）。`;
    } else {
      recommendedLevel = 'minor';
      reason = `检测到 ${counts.feat} 项 feat 新增功能，按 SemVer 2.0.0 建议递增 MINOR。`;
    }
  } else if (counts.fix > 0 || counts.perf > 0) {
    recommendedLevel = 'patch';
    reason = `检测到 ${counts.fix} 项 fix 与 ${counts.perf} 项 perf 优化，建议递增 PATCH。`;
  }

  const recommendedVersion = bumpVersion(current.raw, recommendedLevel);
  const options = [
    { level: 'keep', version: bumpVersion(current.raw, 'keep'), label: '保持当前版本（不升级版本号）' },
    { level: 'patch', version: bumpVersion(current.raw, 'patch'), label: 'PATCH 修订升级（修复 / 小幅迭代）' },
    { level: 'minor', version: bumpVersion(current.raw, 'minor'), label: 'MINOR 次版本升级（新功能 / 阶段性更新）' },
  ];
  if (!isPreLaunch) {
    options.push({
      level: 'major',
      version: bumpVersion(current.raw, 'major'),
      label: 'MAJOR 主版本升级（不兼容变更）',
    });
  }

  return {
    currentVersion: current.raw,
    isPreLaunch,
    recommendedLevel,
    recommendedVersion,
    reason,
    counts,
    options,
    changelogSections: buildChangelogSections(parsed),
  };
}

/**
 * Format changelog sections object into markdown lines.
 * @param {Record<string, string[]>} sections
 * @returns {string}
 */
export function formatChangelogSections(sections) {
  const blocks = [];
  for (const [heading, items] of Object.entries(sections)) {
    if (!items || items.length === 0) continue;
    blocks.push(`### ${heading}\n${items.map((item) => `- ${item}`).join('\n')}`);
  }
  return blocks.join('\n\n');
}

/**
 * Promote [Unreleased] (or insert draft sections) into a new release heading in CHANGELOG.md.
 * @param {string} existingContent
 * @param {string} targetVersion
 * @param {string} dateStr YYYY-MM-DD
 * @param {Record<string, string[]>} [fallbackSections]
 * @returns {string}
 */
export function updateChangelogContent(
  existingContent,
  targetVersion,
  dateStr,
  fallbackSections = {},
) {
  const version = parseVersion(targetVersion).raw;
  const headingMarker = `## [${version}]`;
  if (existingContent.includes(headingMarker)) {
    throw new Error(`CHANGELOG.md already contains an entry for ${headingMarker}.`);
  }

  const unreleasedHeaderRe = /^## \[Unreleased\]\s*$/m;
  const headerMatch = unreleasedHeaderRe.exec(existingContent);
  const fallbackBody =
    formatChangelogSections(fallbackSections) || '### Changed\n- Maintenance release.';

  if (!headerMatch) {
    const trimmed = existingContent.trimEnd();
    return `${trimmed}\n\n## [Unreleased]\n\n## [${version}] - ${dateStr}\n\n${fallbackBody}\n`;
  }

  const afterUnreleasedIdx = headerMatch.index + headerMatch[0].length;
  const rest = existingContent.slice(afterUnreleasedIdx);
  const nextReleaseMatch = /^## \[/m.exec(rest);

  const unreleasedBody = (
    nextReleaseMatch ? rest.slice(0, nextReleaseMatch.index) : rest
  ).trim();
  const remainder = nextReleaseMatch ? rest.slice(nextReleaseMatch.index) : '';
  const releaseBody = unreleasedBody.length > 0 ? unreleasedBody : fallbackBody;

  const beforeUnreleased = existingContent.slice(0, headerMatch.index);
  const tail = remainder.length > 0 ? `\n\n${remainder.trimStart()}` : '\n';
  return `${beforeUnreleased}## [Unreleased]\n\n## [${version}] - ${dateStr}\n\n${releaseBody}${tail}`;
}
