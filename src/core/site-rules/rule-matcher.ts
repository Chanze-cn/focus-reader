import type { SiteRule, UserSettings } from '@/types/storage';

export type EffectiveTriggerPolicy = 'BLOCK' | 'FORCE_ALLOW' | 'AUTO' | 'MANUAL_WAIT';

const RULE_PATTERN = /^(?:https?:\/\/)?([^\s/?#@\\]+)(?:\/[^?#\\]*)?$/i;

function parseWebUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function matchesGlob(value: string, pattern: string): boolean {
  // Match successive literal portions of the glob without regex backtracking.
  const [prefix = '', ...segments] = pattern.split(/\*+/);
  const suffix = segments.pop() ?? '';
  if (!value.startsWith(prefix) || !value.endsWith(suffix)) return false;

  const end = value.length - suffix.length;
  let offset = prefix.length;
  for (const segment of segments) {
    const start = value.indexOf(segment, offset);
    if (start === -1) return false;
    offset = start + segment.length;
  }
  return offset <= end;
}

function parseRule(
  pattern: string,
  defaultProtocol: string,
): {
  url: URL;
  hasPort: boolean;
} | null {
  const authority = RULE_PATTERN.exec(pattern)?.[1];
  if (!authority || authority.endsWith(':')) return null;
  const schemeSpecified = /^https?:\/\//i.test(pattern);
  const url = parseWebUrl(schemeSpecified ? pattern : `${defaultProtocol}//${pattern}`);
  if (!url || !url.hostname.replace(/\.$/, '')) return null;
  return { url, hasPort: /:\d+$/.test(authority) };
}

export function isValidSiteRulePattern(pattern: string): boolean {
  return parseRule(pattern.trim(), 'https:') !== null;
}

function matchesRule(url: URL, pattern: string): boolean {
  const parsed = parseRule(pattern, url.protocol);
  if (!parsed) return false;
  const { url: ruleUrl, hasPort } = parsed;
  if (ruleUrl.protocol !== url.protocol || (hasPort && ruleUrl.port !== url.port)) return false;

  const hostname = url.hostname.replace(/\.$/, '');
  const ruleHostname = ruleUrl.hostname.replace(/\.$/, '');
  const hostMatches = ruleHostname.includes('*')
    ? matchesGlob(hostname, ruleHostname)
    : hostname === ruleHostname || hostname.endsWith(`.${ruleHostname}`);
  if (!hostMatches) return false;

  const rulePath = ruleUrl.pathname;
  if (rulePath.includes('*')) return matchesGlob(url.pathname, rulePath);
  const pathPrefix = rulePath.endsWith('/') ? rulePath : `${rulePath}/`;
  return url.pathname === rulePath || url.pathname.startsWith(pathPrefix);
}

export function resolveTriggerPolicy(
  url: string,
  rules: SiteRule[],
  defaultTriggerMode: UserSettings['defaultTriggerMode'],
): { policy: EffectiveTriggerPolicy; matchedRule?: SiteRule } {
  const defaultPolicy = defaultTriggerMode === 'MANUAL_ONLY' ? 'MANUAL_WAIT' : 'AUTO';
  const pageUrl = parseWebUrl(url);
  if (!pageUrl) return { policy: defaultPolicy };

  let matchedRule: SiteRule | undefined;
  let longestMatch = 0;
  for (const rule of rules) {
    const pattern = rule.pattern.trim();
    if (pattern.length < longestMatch || !matchesRule(pageUrl, pattern)) continue;
    if (
      pattern.length > longestMatch ||
      (rule.policy === 'BLOCK' && matchedRule?.policy !== 'BLOCK')
    ) {
      matchedRule = rule;
      longestMatch = pattern.length;
    }
  }

  return matchedRule ? { policy: matchedRule.policy, matchedRule } : { policy: defaultPolicy };
}
