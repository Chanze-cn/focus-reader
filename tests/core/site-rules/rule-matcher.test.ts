import { describe, expect, it } from 'vitest';
import { resolveTriggerPolicy } from '@/core/site-rules/rule-matcher';
import type { SiteRule } from '@/types/storage';

function rule(pattern: string, policy: SiteRule['policy'] = 'BLOCK'): SiteRule {
  return { id: `${pattern}:${policy}`, pattern, policy, createdAt: 1 };
}

describe('resolveTriggerPolicy', () => {
  it.each([
    ['zhihu.com', 'https://zhihu.com/'],
    [' ZHIHU.COM ', 'https://zhuanlan.zhihu.com./p/123'],
    ['zhihu.com', 'https://zhihu.com:8443/'],
    ['文档.example', 'https://sub.文档.example/'],
    ['*.readthedocs.io', 'https://stable.project.readthedocs.io/en/stable/'],
    ['example.com/指南', 'https://example.com/指南/入门'],
    ['example.com/guide', 'https://example.com/guide?tab=1#start'],
    ['example.com/guide', 'https://example.com/guide/start'],
    ['example.com/guide/', 'https://example.com/guide/start'],
    ['github.com/*/blob/*', 'https://github.com/org/project/blob/main/docs/article.md'],
    [
      'example.com/build-*/artifacts/**/index.html',
      'https://example.com/build-a/artifacts/en/v1/index.html',
    ],
    ['https://docs.example:8443/guide', 'https://docs.example:8443/guide'],
    ['https://docs.example:443/guide', 'https://docs.example/guide'],
  ])('should match %s against %s', (pattern, url) => {
    const blocked = rule(pattern);
    const allowed = rule(pattern, 'FORCE_ALLOW');
    expect(resolveTriggerPolicy(url, [blocked], 'AUTO')).toEqual({
      policy: 'BLOCK',
      matchedRule: blocked,
    });
    expect(resolveTriggerPolicy(url, [allowed], 'MANUAL_ONLY')).toEqual({
      policy: 'FORCE_ALLOW',
      matchedRule: allowed,
    });
  });

  it.each([
    ['zhihu.com', 'https://evilzhihu.com/'],
    ['zhihu.com', 'https://zhihu.com.evil.example/'],
    ['zhihu.com', 'https://zhihu.com@evil.example/'],
    ['*.readthedocs.io', 'https://readthedocs.io/'],
    ['*.readthedocs.io', 'https://readthedocs.io.evil.example/'],
    ['example.com/guide', 'https://example.com/guides'],
    ['example.com/guide', 'https://example.com/Guide'],
    ['example.com/guide', 'https://example.com/?next=/guide'],
    [
      'example.com/build-*/artifacts/*/index.html',
      'https://example.com/other/artifacts/en/index.html',
    ],
    [
      'example.com/build-*/artifacts/*/index.html',
      'https://example.com/build-a/reports/en/index.html',
    ],
    [
      'example.com/build-*/artifacts/*/index.html',
      'https://example.com/build-a/artifacts/en/index.xml',
    ],
    ['example.com/ab*bc', 'https://example.com/abc'],
    ['https://docs.example/guide', 'http://docs.example/guide'],
    ['docs.example:8443/guide', 'https://docs.example/guide'],
    ['https://docs.example:invalid/guide', 'https://docs.example/guide'],
    ['docs.example://guide', 'https://docs.example/guide'],
    ['https://evil.example@docs.example/guide', 'https://docs.example/guide'],
    ['example.com/guide?mode=1', 'https://example.com/guide'],
    ['zhihu.com', 'data:text/html,zhihu.com'],
    ['zhihu.com', 'not a URL'],
  ])('should ignore nonmatching or invalid pattern %s for %s', (pattern, url) => {
    expect(resolveTriggerPolicy(url, [rule(pattern)], 'MANUAL_ONLY')).toEqual({
      policy: 'MANUAL_WAIT',
    });
  });

  it('should prefer a longer matching path rule regardless of its policy and list order', () => {
    const domain = rule('example.com');
    const path = rule('example.com/docs/*', 'FORCE_ALLOW');
    const url = 'https://help.example.com/docs/article';
    expect(resolveTriggerPolicy(url, [domain, path], 'AUTO').matchedRule).toBe(path);
    expect(resolveTriggerPolicy(url, [path, domain], 'AUTO').matchedRule).toBe(path);
  });

  it('should prefer BLOCK on ties between matching patterns of equal length', () => {
    const blocked = rule('example.com/*/read');
    const allowed = rule('example.com/docs/*', 'FORCE_ALLOW');
    const url = 'https://example.com/docs/read';
    expect(blocked.pattern).toHaveLength(allowed.pattern.length);
    expect(resolveTriggerPolicy(url, [blocked, allowed], 'AUTO').matchedRule).toBe(blocked);
    expect(resolveTriggerPolicy(url, [allowed, blocked], 'AUTO').matchedRule).toBe(blocked);
  });

  it('should respect the default mode when no rule matches', () => {
    const url = 'https://example.com/';
    expect(resolveTriggerPolicy(url, [], 'AUTO')).toEqual({ policy: 'AUTO' });
    expect(resolveTriggerPolicy(url, [], 'MANUAL_ONLY')).toEqual({ policy: 'MANUAL_WAIT' });
  });
});
