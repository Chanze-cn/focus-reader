import type { MouseEvent, ReactElement, ReactNode } from 'react';
import { ChartNoAxesCombined, Gauge, ListTree, Settings2 } from 'lucide-react';
import type { DashboardRange } from '@/core/analytics/reading-insights';
import type { DashboardTheme } from '@/hooks/use-dashboard-theme';
import { THEMES, type UserSettings } from '@/types/storage';
import { cn } from '@/utils/cn';

export const DASHBOARD_SECTIONS = [
  { route: 'overview', label: '总览与成长趋势', heading: '阅读成长', icon: ChartNoAxesCombined },
  { route: 'sessions', label: '单篇复盘与时间轴', heading: '单篇阅读复盘', icon: ListTree },
  { route: 'training', label: '阅读诊断与训练洞察', heading: '阅读诊断与训练', icon: Gauge },
  { route: 'settings', label: '设置与数据备份', heading: '设置与数据备份', icon: Settings2 },
] as const;

export type DashboardRoute = (typeof DASHBOARD_SECTIONS)[number]['route'];

export interface DashboardLocation {
  route: DashboardRoute;
  range: DashboardRange;
  sessionId: string | null;
}

const THEME_LABELS: Record<UserSettings['theme'], string> = {
  light: '浅色',
  'warm-paper': '暖纸色',
  dark: '深色',
  system: '跟随系统',
};

export const DASHBOARD_RANGES = [
  { value: 7, label: '近 7 天' },
  { value: 30, label: '近 30 天' },
  { value: 90, label: '近 90 天' },
  { value: 'all', label: '全部' },
] as const;

export function dashboardHref({ route, range, sessionId }: DashboardLocation): string {
  const params = new URLSearchParams({ route, range: String(range) });
  if (sessionId) params.set('sessionId', sessionId);
  return `?${params}`;
}

interface DashboardLayoutProps {
  location: DashboardLocation;
  onNavigate: (location: DashboardLocation) => void;
  themeControls: DashboardTheme;
  children: ReactNode;
}

export function DashboardLayout({
  location,
  onNavigate,
  themeControls,
  children,
}: DashboardLayoutProps): ReactElement {
  const { route, range } = location;
  const section =
    DASHBOARD_SECTIONS.find((entry) => entry.route === route) ?? DASHBOARD_SECTIONS[0];
  const { theme, pending, error, selectTheme } = themeControls;

  function follow(event: MouseEvent<HTMLAnchorElement>, next: DashboardLocation): void {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return;
    event.preventDefault();
    onNavigate(next);
  }

  const overview: DashboardLocation = { route: 'overview', range, sessionId: null };

  return (
    <>
      <header className="border-b border-fr-border bg-fr-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <a
            href={dashboardHref(overview)}
            onClick={(event) => follow(event, overview)}
            className="flex min-h-10 items-center gap-2.5 rounded-md font-semibold"
          >
            <img src="/icon/mark.svg" alt="" className="size-8" />
            <span>
              清读 <span className="ml-1 text-sm font-medium text-fr-secondary">FocusReader</span>
            </span>
          </a>
          <label className="flex items-center gap-2 text-sm text-fr-secondary">
            主题
            <select
              className="min-h-10 rounded-md border border-fr-border bg-fr-surface px-2.5 text-sm text-fr-primary"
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
            <p role="alert" className="w-full text-right text-sm text-fr-secondary">
              {error}
            </p>
          )}
        </div>
        <nav
          aria-label="看板导航"
          className="mx-auto grid max-w-6xl grid-cols-2 gap-1 px-4 pb-2 sm:flex sm:flex-wrap sm:gap-2 sm:px-6"
        >
          {DASHBOARD_SECTIONS.map(({ route, label, icon: Icon }) => {
            const selected = route === section.route;
            const next: DashboardLocation = { route, range, sessionId: null };
            return (
              <a
                key={route}
                href={dashboardHref(next)}
                onClick={(event) => follow(event, next)}
                aria-current={selected ? 'page' : undefined}
                className={cn(
                  'flex min-h-10 items-center gap-2 rounded-md px-2.5 py-2 text-xs leading-snug font-medium sm:px-3 sm:text-sm',
                  selected
                    ? 'bg-fr-focused-soft text-fr-accent'
                    : 'text-fr-secondary hover:bg-fr-subtle',
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {label}
              </a>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[clamp(1.5rem,3vw,2rem)] leading-tight font-semibold tracking-tight">
            {section.heading}
          </h1>
          {route !== 'settings' && (
            <div
              role="group"
              aria-label="时间范围"
              className="flex flex-wrap gap-0.5 rounded-md border border-fr-border bg-fr-surface p-1"
            >
              {DASHBOARD_RANGES.map(({ value, label }) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={range === value}
                  onClick={() => onNavigate({ ...location, range: value })}
                  className={cn(
                    'min-h-8 rounded-md px-2.5 text-sm font-medium tabular-nums',
                    range === value
                      ? 'bg-fr-focused-soft text-fr-accent'
                      : 'text-fr-secondary hover:bg-fr-subtle',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        {children}
      </main>
    </>
  );
}
