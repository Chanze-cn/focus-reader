import type { ReactElement } from 'react';
import type { SiteRule, SiteRulePolicy } from '@/types/storage';
import { Card } from '@/ui/primitives/Card';

const OPTIONS = [
  { value: null, label: '智能自动' },
  { value: 'FORCE_ALLOW', label: '始终开启' },
  { value: 'BLOCK', label: '在此站禁用' },
] as const;

interface SitePolicySegmentProps {
  hostname: string;
  policy: SiteRulePolicy | null;
  overridingRule?: SiteRule;
  pending: boolean;
  onChange: (policy: SiteRulePolicy | null) => void;
}

export function SitePolicySegment({
  hostname,
  policy,
  overridingRule,
  pending,
  onChange,
}: SitePolicySegmentProps): ReactElement {
  return (
    <Card aria-labelledby="fr-popup-site-title" className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="fr-popup-site-title" className="shrink-0 text-sm font-semibold">
          站点策略
        </h2>
        <span title={hostname} className="truncate text-xs text-fr-secondary">
          {hostname}
        </span>
      </div>
      <fieldset
        aria-labelledby="fr-popup-site-title"
        disabled={pending}
        className="grid grid-cols-3 gap-1 rounded-full bg-fr-subtle p-1"
      >
        {OPTIONS.map(({ value, label }) => (
          <label key={label} className="block text-center text-xs font-medium">
            <input
              type="radio"
              name="fr-popup-site-policy"
              value={value ?? 'AUTO'}
              checked={policy === value}
              onChange={() => onChange(value)}
              className="peer sr-only"
            />
            <span className="flex min-h-7 cursor-pointer items-center justify-center rounded-full px-1 text-fr-secondary hover:bg-fr-surface peer-checked:bg-fr-surface peer-checked:font-semibold peer-checked:text-fr-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-fr-accent peer-disabled:cursor-default peer-disabled:opacity-60">
              {label}
            </span>
          </label>
        ))}
      </fieldset>
      {overridingRule && (
        <p className="break-all text-xs leading-relaxed text-fr-secondary">
          当前页面按 {overridingRule.pattern} 规则
          {overridingRule.policy === 'BLOCK' ? '禁用' : '开启'}。
        </p>
      )}
    </Card>
  );
}
