import type { ReactElement } from 'react';
import { ChartNoAxesCombined, Gauge, ListTree, Settings2 } from 'lucide-react';
import { useDashboardTheme } from '@/hooks/use-dashboard-theme';
import { THEMES, type UserSettings } from '@/types/storage';
import { TodayOverview } from '@/ui/dashboard/TodayOverview';
import { Card } from '@/ui/primitives/Card';
import { cn } from '@/utils/cn';

const THEME_LABELS: Record<UserSettings['theme'], string> = {
  light: '浅色',
  'warm-paper': '暖纸色',
  dark: '深色',
  system: '跟随系统',
};

const SECTIONS = [
  { route: 'overview', label: '总览看板', icon: ChartNoAxesCombined },
  { route: 'sessions', label: '单篇复盘与诊断', icon: ListTree },
  { route: 'training', label: '提速训练中心', icon: Gauge },
  { route: 'settings', label: '站点规则与设置', icon: Settings2 },
] as const;

export function App(): ReactElement {
  const route = new URLSearchParams(window.location.search).get('route');
  const section = SECTIONS.find((entry) => entry.route === route) ?? SECTIONS[0];
  const { theme, pending, error, selectTheme } = useDashboardTheme();

  return (
    <>
      <header className="border-b border-fr-border bg-fr-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <a
            href="dashboard.html"
            className="flex min-h-10 items-center gap-3 rounded-md font-semibold"
          >
            <img src="/icon/mark.svg" alt="" className="size-9" />
            <span>
              清读 <span className="ml-1 text-sm font-medium text-fr-secondary">FocusReader</span>
            </span>
          </a>
          <div>
            <label className="flex items-center gap-3 text-sm text-fr-secondary">
              主题
              <select
                className="min-h-10 rounded-md border border-fr-border bg-fr-surface px-3 text-fr-primary"
                value={theme}
                disabled={pending}
                onChange={({ currentTarget }) => {
                  const selected = THEMES.find((option) => option === currentTarget.value);
                  if (selected) void selectTheme(selected);
                }}
              >
                {THEMES.map((value) => (
                  <option key={value} value={value}>
                    {THEME_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
            {error && (
              <p role="alert" className="mt-1 text-sm text-fr-secondary">
                {error}
              </p>
            )}
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-6 px-6 py-8 md:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="看板导航" className="flex flex-wrap gap-1 self-start md:flex-col">
          {SECTIONS.map(({ route, label, icon: Icon }) => (
            <a
              key={route}
              href={`?route=${route}`}
              aria-current={route === section.route ? 'page' : undefined}
              className={cn(
                'flex min-h-10 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium',
                route === section.route
                  ? 'bg-fr-focused-soft text-fr-accent'
                  : 'text-fr-secondary hover:bg-fr-subtle',
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </a>
          ))}
        </nav>
        <main className="space-y-5">
          <h1 className="text-[28px] leading-tight font-semibold tracking-tight">
            {section.label}
          </h1>
          {section.route === 'overview' ? (
            <TodayOverview />
          ) : (
            <Card className="p-6 text-sm text-fr-secondary">此功能尚未开放。</Card>
          )}
        </main>
      </div>
    </>
  );
}
