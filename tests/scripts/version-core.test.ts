import { describe, expect, it } from 'vitest';
import {
  bumpVersion,
  compareVersions,
  isValidExtensionVersion,
  parseConventionalCommit,
  parseVersion,
  suggestNextVersion,
  updateChangelogContent,
} from '../../scripts/version-core.mjs';

describe('version-core (SemVer 2.0.0 + Chromium MV3)', () => {
  it('validates strict 3-part MV3-compatible SemVer strings', () => {
    expect(parseVersion('0.0.1')).toEqual({ major: 0, minor: 0, patch: 1, raw: '0.0.1' });
    expect(parseVersion('v1.2.3')).toEqual({ major: 1, minor: 2, patch: 3, raw: '1.2.3' });
    expect(isValidExtensionVersion('0.10.25')).toBe(true);

    // Invalid cases: 0.0.0, leading zeros, prerelease suffix, >65535
    expect(isValidExtensionVersion('0.0.0')).toBe(false);
    expect(isValidExtensionVersion('0.01.0')).toBe(false);
    expect(isValidExtensionVersion('0.1.0-alpha.1')).toBe(false);
    expect(isValidExtensionVersion('1.0.65536')).toBe(false);
    expect(isValidExtensionVersion('1.0')).toBe(false);
  });

  it('compares and bumps versions accurately', () => {
    expect(compareVersions('0.0.1', '0.0.2')).toBe(-1);
    expect(compareVersions('0.1.0', '0.0.9')).toBe(1);
    expect(compareVersions('1.2.3', '1.2.3')).toBe(0);

    expect(bumpVersion('0.0.1', 'keep')).toBe('0.0.1');
    expect(bumpVersion('0.0.1', 'patch')).toBe('0.0.2');
    expect(bumpVersion('0.0.1', 'minor')).toBe('0.1.0');
    expect(bumpVersion('0.2.5', 'major')).toBe('1.0.0');
  });

  it('parses conventional commits including breaking changes', () => {
    expect(parseConventionalCommit('feat(hud): add focus ring')).toMatchObject({
      type: 'feat',
      scope: 'hud',
      description: 'add focus ring',
      breaking: false,
    });
    expect(parseConventionalCommit('feat(storage)!: migrate schema')).toMatchObject({
      type: 'feat',
      scope: 'storage',
      breaking: true,
    });
    expect(
      parseConventionalCommit('refactor(core): drop old field', 'BREAKING CHANGE: old field removed'),
    ).toMatchObject({
      type: 'refactor',
      breaking: true,
    });
  });

  it('defaults pre-launch (0.x.y) functional suggestions to PATCH and stays below 1.0.0', () => {
    const breakingSuggestion = suggestNextVersion('0.0.1', [
      { subject: 'feat(storage)!: change backup format' },
    ]);
    expect(breakingSuggestion.isPreLaunch).toBe(true);
    expect(breakingSuggestion.recommendedLevel).toBe('patch');
    expect(breakingSuggestion.recommendedVersion).toBe('0.0.2');
    expect(breakingSuggestion.options.some((o) => o.level === 'major')).toBe(false);

    const featSuggestion = suggestNextVersion('0.0.3', [
      { subject: 'feat(storage): sync dynamic article metadata' },
    ]);
    expect(featSuggestion.recommendedLevel).toBe('patch');
    expect(featSuggestion.recommendedVersion).toBe('0.0.4');

    const fixSuggestion = suggestNextVersion('0.0.1', [{ subject: 'fix(hud): prevent flicker' }]);
    expect(fixSuggestion.recommendedLevel).toBe('patch');
    expect(fixSuggestion.recommendedVersion).toBe('0.0.2');

    const docsOnly = suggestNextVersion('0.0.1', [
      { subject: 'docs(standards): add versioning policy' },
      { subject: 'ci(release): add version check' },
    ]);
    expect(docsOnly.recommendedLevel).toBe('keep');
    expect(docsOnly.recommendedVersion).toBe('0.0.1');
  });

  it('uses standard SemVer major/minor/patch rules once >= 1.0.0', () => {
    const breakingGa = suggestNextVersion('1.2.0', [
      { subject: 'feat(api)!: change message contract' },
    ]);
    expect(breakingGa.isPreLaunch).toBe(false);
    expect(breakingGa.recommendedLevel).toBe('major');
    expect(breakingGa.recommendedVersion).toBe('2.0.0');
  });

  it('promotes [Unreleased] entries into a dated release section in CHANGELOG.md', () => {
    const input = `# Changelog\n\n## [Unreleased]\n\n### Fixed\n- Fix scroll jitter\n\n## [0.0.1] - 2026-12-10\n\n### Added\n- Initial baseline\n`;
    const output = updateChangelogContent(input, '0.0.2', '2026-12-11');
    expect(output).toContain('## [Unreleased]\n\n## [0.0.2] - 2026-12-11\n\n### Fixed\n- Fix scroll jitter');
    expect(output).toContain('## [0.0.1] - 2026-12-10');
  });
});
