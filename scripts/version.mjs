#!/usr/bin/env node
/**
 * FocusReader Version Management CLI
 *
 * Usage:
 *   node scripts/version.mjs check
 *   node scripts/version.mjs suggest [--base <ref>] [--json]
 *   node scripts/version.mjs bump <target-version> [--dry-run] [--no-changelog] [--date YYYY-MM-DD]
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  compareVersions,
  formatChangelogSections,
  parseVersion,
  suggestNextVersion,
  updateChangelogContent,
} from './version-core.mjs';

const ROOT_DIR = process.cwd();
const PKG_PATH = resolve(ROOT_DIR, 'package.json');
const CHANGELOG_PATH = resolve(ROOT_DIR, 'CHANGELOG.md');

function readPackageJson() {
  return JSON.parse(readFileSync(PKG_PATH, 'utf8'));
}

function runGit(args) {
  try {
    return execFileSync('git', args, {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return '';
  }
}

function detectBaseRef(explicitBase) {
  if (explicitBase) return explicitBase;
  const currentBranch = runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (currentBranch && currentBranch !== 'main' && currentBranch !== 'HEAD') {
    const mergeBase = runGit(['merge-base', 'main', 'HEAD']);
    if (mergeBase) return 'main';
  }
  const latestSemverTag = runGit([
    'tag',
    '--list',
    'v[0-9]*.[0-9]*.[0-9]*',
    '--sort=-v:refname',
  ])
    .split('\n')
    .map((t) => t.trim())
    .find(Boolean);
  return latestSemverTag || '';
}

function readCommitsSince(baseRef) {
  const range = baseRef ? `${baseRef}..HEAD` : 'HEAD';
  const limitArgs = baseRef ? [] : ['-n', '20'];
  const raw = runGit([
    'log',
    range,
    ...limitArgs,
    '--no-merges',
    '--format=%s%x1f%b%x1e',
  ]);
  if (!raw) return [];
  return raw
    .split('\x1e')
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const [subject = '', body = ''] = chunk.split('\x1f');
      return { subject: subject.trim(), body: body.trim() };
    });
}

function cmdCheck() {
  const pkg = readPackageJson();
  const parsed = parseVersion(pkg.version);
  const stage = parsed.major === 0 ? 'pre-launch (0.x.y)' : 'GA (>= 1.0.0)';
  console.log(`✔ Version "${parsed.raw}" is valid SemVer 2.0.0 & Chromium MV3 [${stage}].`);
}

function cmdSuggest(args) {
  const jsonOutput = args.includes('--json');
  const baseIdx = args.indexOf('--base');
  const explicitBase = baseIdx >= 0 ? args[baseIdx + 1] : undefined;

  const pkg = readPackageJson();
  const baseRef = detectBaseRef(explicitBase);
  const commits = readCommitsSince(baseRef);
  const result = suggestNextVersion(pkg.version, commits);

  const payload = {
    ...result,
    baseRef: baseRef || '(recent commits)',
    branch: runGit(['rev-parse', '--abbrev-ref', 'HEAD']) || 'HEAD',
  };

  if (jsonOutput) {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  console.log('=== FocusReader 版本号建议报告 ===');
  console.log(`当前分支   : ${payload.branch}`);
  console.log(`对比基线   : ${payload.baseRef}`);
  console.log(
    `当前版本   : ${payload.currentVersion} (${payload.isPreLaunch ? '未正式上线 0.x.y 阶段' : '正式版 >= 1.0.0'})`,
  );
  console.log(
    `提交统计   : 共 ${payload.counts.total} 条（breaking: ${payload.counts.breaking}, feat: ${payload.counts.feat}, fix: ${payload.counts.fix}, perf: ${payload.counts.perf}, other: ${payload.counts.other}）`,
  );
  console.log(`建议版本   : ${payload.recommendedVersion} [${payload.recommendedLevel.toUpperCase()}]`);
  console.log(`建议理由   : ${payload.reason}`);
  console.log('\n备选方案（需由用户最终确认）：');
  for (const opt of payload.options) {
    const mark = opt.level === payload.recommendedLevel ? ' (推荐)' : '';
    console.log(`  - ${opt.version} [${opt.level.toUpperCase()}]${mark} — ${opt.label}`);
  }
  if (payload.isPreLaunch) {
    console.log('  - 1.0.0 [GA] — 仅在用户明确宣布正式上线时手动指定');
  }

  const draftNotes = formatChangelogSections(payload.changelogSections);
  if (draftNotes) {
    console.log('\n草稿 Changelog 条目：');
    console.log(draftNotes);
  }
}

function cmdBump(args) {
  const targetArg = args.find((a) => !a.startsWith('--'));
  if (!targetArg) {
    console.error('Usage: pnpm version:bump <MAJOR.MINOR.PATCH> [--dry-run] [--no-changelog] [--date YYYY-MM-DD]');
    process.exit(1);
  }

  const dryRun = args.includes('--dry-run');
  const skipChangelog = args.includes('--no-changelog');
  const dateIdx = args.indexOf('--date');
  const dateStr =
    (dateIdx >= 0 ? args[dateIdx + 1] : undefined) ||
    new Date().toISOString().slice(0, 10);

  const pkg = readPackageJson();
  const current = parseVersion(pkg.version);
  const target = parseVersion(targetArg);
  const cmp = compareVersions(target.raw, current.raw);

  if (cmp === 0) {
    console.log(`ℹ Target version "${target.raw}" equals current version. No files changed.`);
    return;
  }

  const direction = cmp > 0 ? 'upgrade' : 'reset/downgrade';
  console.log(`Version ${direction}: ${current.raw} -> ${target.raw}${dryRun ? ' (dry-run)' : ''}`);

  if (!dryRun) {
    pkg.version = target.raw;
    writeFileSync(PKG_PATH, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
    console.log(`✔ Updated package.json -> "${target.raw}"`);
  }

  if (!skipChangelog && existsSync(CHANGELOG_PATH)) {
    const existing = readFileSync(CHANGELOG_PATH, 'utf8');
    const baseRef = detectBaseRef(undefined);
    const commits = readCommitsSince(baseRef);
    const { changelogSections } = suggestNextVersion(current.raw, commits);
    const updated = updateChangelogContent(existing, target.raw, dateStr, changelogSections);
    if (dryRun) {
      console.log(`ℹ [dry-run] Would update CHANGELOG.md with ## [${target.raw}] - ${dateStr}`);
    } else {
      writeFileSync(CHANGELOG_PATH, updated, 'utf8');
      console.log(`✔ Updated CHANGELOG.md with ## [${target.raw}] - ${dateStr}`);
    }
  }
}

const [command, ...rest] = process.argv.slice(2);

try {
  switch (command) {
    case 'check':
      cmdCheck();
      break;
    case 'suggest':
      cmdSuggest(rest);
      break;
    case 'bump':
      cmdBump(rest);
      break;
    default:
      console.error('Usage: node scripts/version.mjs <check|suggest|bump> [options]');
      process.exit(1);
  }
} catch (error) {
  console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
