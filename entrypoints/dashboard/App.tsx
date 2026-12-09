import { lazy, Suspense, useEffect, useMemo, useState, type ReactElement } from 'react';
import { getDashboardPeriod } from '@/core/analytics/reading-insights';
import { useDashboardTheme } from '@/hooks/use-dashboard-theme';
import {
  DASHBOARD_RANGES,
  DASHBOARD_SECTIONS,
  DashboardLayout,
  dashboardHref,
  type DashboardLocation,
} from '@/ui/dashboard/DashboardLayout';
import { DashboardPending } from '@/ui/dashboard/DashboardStatus';
import { OverviewTab } from '@/ui/dashboard/OverviewTab';

const DiagnosticsTab = lazy(() =>
  import('@/ui/dashboard/DiagnosticsTab').then(({ DiagnosticsTab }) => ({
    default: DiagnosticsTab,
  })),
);
const SessionsTab = lazy(() =>
  import('@/ui/dashboard/SessionsTab').then(({ SessionsTab }) => ({ default: SessionsTab })),
);

const SettingsAndBackupTab = lazy(() =>
  import('@/ui/dashboard/settings/SettingsAndBackupTab').then(({ SettingsAndBackupTab }) => ({
    default: SettingsAndBackupTab,
  })),
);

function readLocation(): DashboardLocation {
  const search = new URLSearchParams(window.location.search);
  const sessionId = search.get('sessionId') || null;
  const requested = search.get('route') ?? search.get('tab');
  const route = DASHBOARD_SECTIONS.find((section) => section.route === requested)?.route;
  const range =
    DASHBOARD_RANGES.find(({ value }) => String(value) === search.get('range'))?.value ?? 30;
  return { route: sessionId ? 'sessions' : (route ?? 'overview'), range, sessionId };
}

export function App(): ReactElement {
  const [location, setLocation] = useState(readLocation);
  const preferences = useDashboardTheme();
  const period = useMemo(() => getDashboardPeriod(location.range), [location.range]);

  useEffect(() => {
    const sync = (): void => setLocation(readLocation());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  function navigate(next: DashboardLocation, replace = false): void {
    if (dashboardHref(next) === dashboardHref(location)) return;
    if (replace) window.history.replaceState(null, '', dashboardHref(next));
    else window.history.pushState(null, '', dashboardHref(next));
    setLocation(next);
  }

  const tabs = {
    overview: (
      <OverviewTab key={location.range} period={period} baselineWpm={preferences.baselineWpm} />
    ),
    sessions: (
      <SessionsTab
        key={location.range}
        range={period.current}
        sessionId={location.sessionId}
        onSelect={(sessionId) => navigate({ ...location, sessionId }, sessionId === null)}
      />
    ),
    training: (
      <DiagnosticsTab
        key={location.range}
        range={period.current}
        baselineWpm={preferences.baselineWpm}
        pacerStepIncrementRatio={preferences.pacerStepIncrementRatio}
      />
    ),
    settings: <SettingsAndBackupTab settings={preferences.settings} ready={preferences.ready} />,
  };

  return (
    <DashboardLayout location={location} onNavigate={navigate} themeControls={preferences}>
      <Suspense fallback={<DashboardPending />}>{tabs[location.route]}</Suspense>
    </DashboardLayout>
  );
}
