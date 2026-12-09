import type { ReactElement } from 'react';
import { ChartNoAxesCombined, Settings2 } from 'lucide-react';
import { resolveTriggerPolicy } from '@/core/site-rules/rule-matcher';
import { usePopupController } from '@/hooks/use-popup-controller';
import { isSiteHostRule } from '@/storage/settings-store';
import { ActiveTabCard } from '@/ui/popup/ActiveTabCard';
import { SitePolicySegment } from '@/ui/popup/SitePolicySegment';
import { TodaySummaryCard } from '@/ui/popup/TodaySummaryCard';
import { Button } from '@/ui/primitives/Button';

export function App(): ReactElement {
  const popup = usePopupController();
  const { page, settings, rules, pending } = popup;
  const tab = 'tab' in page ? page.tab : null;
  const { policy, matchedRule } = resolveTriggerPolicy(
    tab?.url ?? '',
    rules ?? [],
    settings.defaultTriggerMode,
  );
  const hostPolicy =
    tab && rules
      ? (resolveTriggerPolicy(
          tab.url,
          rules.filter((rule) => isSiteHostRule(rule, tab.hostname)),
          settings.defaultTriggerMode,
        ).matchedRule?.policy ?? null)
      : null;
  const overridden = tab && matchedRule && !isSiteHostRule(matchedRule, tab.hostname);

  return (
    <main className="flex max-h-[540px] w-[360px] flex-col gap-3 overflow-y-auto bg-fr-app p-3 text-left">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <img src="/icon/mark.svg" alt="" className="size-8" />
          <h1 className="text-base leading-tight font-semibold">
            清读 <span className="ml-1 text-xs font-medium text-fr-secondary">FocusReader</span>
          </h1>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            className="size-8 min-h-8 p-0"
            aria-label="打开全屏数据看板"
            title="打开全屏数据看板"
            disabled={pending}
            onClick={() => void popup.openDashboard()}
          >
            <ChartNoAxesCombined className="size-4" aria-hidden="true" />
          </Button>
          <Button
            variant="secondary"
            className="size-8 min-h-8 p-0"
            aria-label="全局设置"
            title="全局设置"
            disabled={pending}
            onClick={() => void popup.openDashboard({ route: 'settings' })}
          >
            <Settings2 className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </header>
      {(popup.error || popup.preferencesError) && (
        <p role="alert" className="rounded-md bg-fr-stalled-soft px-3 py-2 text-sm text-fr-primary">
          {popup.error || popup.preferencesError}
        </p>
      )}
      <ActiveTabCard
        page={page}
        policy={policy}
        pending={pending}
        onToggleTracking={(action) => void popup.toggleTracking(action)}
        onAssistChange={(patch) => void popup.updateAssist(patch)}
        onReview={(sessionId) => void popup.openDashboard({ route: 'sessions', sessionId })}
        onReload={() => void popup.reloadTab()}
      />
      {tab && rules && (
        <SitePolicySegment
          hostname={tab.hostname}
          policy={hostPolicy}
          overridingRule={overridden ? matchedRule : undefined}
          pending={pending}
          onChange={(next) => void popup.changePolicy(next)}
        />
      )}
      <TodaySummaryCard
        result={popup.summary}
        goalMinutes={settings.dailyFocusGoalMinutes}
        baselineWpm={settings.baselineWpm}
      />
    </main>
  );
}
