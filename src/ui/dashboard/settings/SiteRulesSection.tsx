import { SegmentedControl } from '@/ui/primitives/SegmentedControl';
import { AlertBanner } from '@/ui/primitives/AlertBanner';
import { useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { isValidSiteRulePattern } from '@/core/site-rules/rule-matcher';
import {
  getSiteRules,
  removeSiteRule,
  subscribeSiteRules,
  upsertSiteRule,
} from '@/storage/settings-store';
import type { SiteRule, SiteRulePolicy } from '@/types/storage';
import { Button } from '@/ui/primitives/Button';
import { Card } from '@/ui/primitives/Card';
import { SETTINGS_INPUT } from './PreferenceFields';

const POLICIES = [
  { value: 'FORCE_ALLOW', label: '白名单' },
  { value: 'BLOCK', label: '黑名单' },
] as const;

interface RuleDraft {
  original?: SiteRule;
  pattern: string;
  policy: SiteRulePolicy;
  note: string;
}

const EMPTY_DRAFT: RuleDraft = { pattern: '', policy: 'FORCE_ALLOW', note: '' };

export function SiteRulesSection(): ReactElement {
  const [rules, setRules] = useState<SiteRule[]>([]);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let useInitial = true;
    const unsubscribe = subscribeSiteRules((values) => {
      useInitial = false;
      setRules(values);
      setReady(true);
    });
    void getSiteRules().then(
      (values) => {
        if (!useInitial) return;
        setRules(values);
        setReady(true);
      },
      () => {
        if (useInitial) setError('暂时无法读取本地站点规则。');
      },
    );
    return () => {
      useInitial = false;
      unsubscribe();
    };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy) return;
    const pattern = draft.pattern.trim();
    if (!isValidSiteRulePattern(pattern)) {
      setError('请输入有效的域名或通配路径，例如 example.com 或 *.example.com/docs/*。');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const note = draft.note.trim();
      await upsertSiteRule({
        id: draft.original?.id ?? crypto.randomUUID(),
        createdAt: draft.original?.createdAt ?? Date.now(),
        pattern,
        policy: draft.policy,
        ...(note && { note }),
      });
      setDraft(EMPTY_DRAFT);
    } catch {
      setError('暂时无法保存站点规则，请重试。');
    } finally {
      setBusy(false);
    }
  }

  function edit(rule: SiteRule): void {
    setError('');
    setDraft({ original: rule, pattern: rule.pattern, policy: rule.policy, note: rule.note ?? '' });
  }

  async function remove(rule: SiteRule): Promise<void> {
    setBusy(true);
    setError('');
    try {
      await removeSiteRule(rule.id);
      if (draft.original?.id === rule.id) setDraft(EMPTY_DRAFT);
    } catch {
      setError('暂时无法删除站点规则，请重试。');
    } finally {
      setBusy(false);
    }
  }

  const search = query.trim().toLowerCase();
  const visible = rules.filter(
    (rule) =>
      rule.pattern.toLowerCase().includes(search) || rule.note?.toLowerCase().includes(search),
  );

  return (
    <Card aria-labelledby="site-rules-heading" className="space-y-5 p-5 sm:p-6">
      <h2 id="site-rules-heading" className="text-lg font-semibold">
        站点黑白名单
      </h2>
      <form onSubmit={(event) => void save(event)}>
        <fieldset className="min-w-0 space-y-3" disabled={busy || !ready}>
          <legend className="mb-2 text-sm font-semibold">
            {draft.original ? '编辑规则' : '新增规则'}
          </legend>
          <div className="grid gap-3 md:grid-cols-[2fr_1fr_2fr]">
            <label className="block space-y-1.5 text-sm font-medium">
              <span className="block">域名或通配路径</span>
              <input
                className={SETTINGS_INPUT}
                placeholder="*.example.com/docs/*"
                spellCheck={false}
                value={draft.pattern}
                onChange={({ currentTarget }) =>
                  setDraft({ ...draft, pattern: currentTarget.value })
                }
              />
            </label>
            <SegmentedControl
              label="名单类型"
              value={draft.policy}
              options={POLICIES}
              onChange={(policy) => setDraft({ ...draft, policy })}
            />
            <label className="block space-y-1.5 text-sm font-medium">
              <span className="block">备注</span>
              <input
                className={SETTINGS_INPUT}
                value={draft.note}
                onChange={({ currentTarget }) => setDraft({ ...draft, note: currentTarget.value })}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{draft.original ? '保存修改' : '添加规则'}</Button>
            {draft.original && (
              <Button
                variant="secondary"
                onClick={() => {
                  setError('');
                  setDraft(EMPTY_DRAFT);
                }}
              >
                取消编辑
              </Button>
            )}
          </div>
        </fieldset>
      </form>
      {error && <AlertBanner tone="warning">{error}</AlertBanner>}
      <label className="block max-w-md space-y-1.5 text-sm font-medium">
        <span className="block">搜索规则</span>
        <input
          className={SETTINGS_INPUT}
          disabled={!ready}
          type="search"
          placeholder="搜索域名、路径或备注"
          value={query}
          onChange={({ currentTarget }) => setQuery(currentTarget.value)}
        />
      </label>
      <div className="grid gap-4 lg:grid-cols-2">
        {POLICIES.map(({ value, label }) => {
          const matching = visible.filter(({ policy }) => policy === value);
          return (
            <section
              key={value}
              aria-label={label}
              className="min-w-0 rounded-md border border-fr-border p-4"
            >
              <h3 className="font-medium">{label}</h3>
              {!matching.length && (
                <p className="mt-2 text-sm text-fr-secondary">
                  {search ? '没有匹配的规则。' : '暂无规则。'}
                </p>
              )}
              {!!matching.length && (
                <ul className="mt-2 divide-y divide-fr-border">
                  {matching.map((rule) => (
                    <li
                      key={rule.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <div className="min-w-0 space-y-0.5 text-sm">
                        <p className="font-medium wrap-break-word">{rule.pattern}</p>
                        {rule.note && (
                          <p className="wrap-break-word text-fr-secondary">{rule.note}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button
                          variant="secondary"
                          aria-label={`编辑 ${rule.pattern}`}
                          disabled={busy}
                          className="min-h-8 px-2.5 py-1"
                          onClick={() => edit(rule)}
                        >
                          编辑
                        </Button>
                        <Button
                          variant="secondary"
                          aria-label={`删除 ${rule.pattern}`}
                          disabled={busy}
                          className="min-h-8 px-2.5 py-1"
                          onClick={() => void remove(rule)}
                        >
                          删除
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </Card>
  );
}
