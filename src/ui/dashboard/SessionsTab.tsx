import { useCallback, useState, type ReactElement } from 'react';
import { ChevronRight } from 'lucide-react';
import type { DateRange } from '@/core/analytics/reading-insights';
import { useDashboardQuery } from '@/hooks/use-dashboard-query';
import {
  listSessionDomains,
  listSessionPage,
  type SessionCursor,
  type SessionPageQuery,
} from '@/storage/repositories/session-repo';
import { Button } from '@/ui/primitives/Button';
import { Card } from '@/ui/primitives/Card';
import { formatDuration } from '@/utils/format';
import { DashboardPending } from './DashboardStatus';
import { formatDateTime, formatPercent } from './format-dashboard';
import { SessionDetailPanel } from './SessionDetailPanel';

type Filters = Pick<SessionPageQuery, 'domain' | 'completion' | 'pacer'>;

const COMPLETION = { all: '全部', finished: '已读完', unfinished: '未读完' } as const;
const PACER = { all: '全部', used: '使用过', unused: '未使用' } as const;
const SELECT =
  'min-h-10 min-w-0 rounded-md border border-fr-border bg-fr-surface px-3 text-sm text-fr-primary';

export function SessionsTab({
  range,
  sessionId,
  onSelect,
}: {
  range: DateRange;
  sessionId: string | null;
  onSelect: (id: string | null) => void;
}): ReactElement {
  const [filters, setFilters] = useState<Filters>({ domain: '', completion: 'all', pacer: 'all' });
  const [cursors, setCursors] = useState<SessionCursor[]>([]);
  const after = cursors.at(-1) ?? null;
  const query = useCallback(
    () => listSessionPage({ range, after, ...filters }),
    [range, after, filters],
  );
  const page = useDashboardQuery(query);
  const domainResult = useDashboardQuery(listSessionDomains);
  const domains = domainResult.status === 'ready' ? domainResult.data : [];

  function filter(patch: Partial<Filters>): void {
    setFilters((current) => ({ ...current, ...patch }));
    setCursors([]);
  }

  if (sessionId) return <SessionDetailPanel sessionId={sessionId} onClose={() => onSelect(null)} />;

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end gap-4 p-5">
        <label className="grid min-w-0 gap-1.5 text-sm text-fr-secondary">
          站点
          <select
            className={SELECT}
            value={filters.domain}
            onChange={(event) => filter({ domain: event.currentTarget.value })}
          >
            <option value="">全部站点</option>
            {filters.domain && !domains.includes(filters.domain) && (
              <option value={filters.domain}>{filters.domain}</option>
            )}
            {domains.map((domain) => (
              <option key={domain} value={domain}>
                {domain}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm text-fr-secondary">
          阅读完成度
          <select
            className={SELECT}
            value={filters.completion}
            onChange={(event) =>
              filter({ completion: event.currentTarget.value as Filters['completion'] })
            }
          >
            {Object.entries(COMPLETION).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm text-fr-secondary">
          Pacer 训练
          <select
            className={SELECT}
            value={filters.pacer}
            onChange={(event) => filter({ pacer: event.currentTarget.value as Filters['pacer'] })}
          >
            {Object.entries(PACER).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
      </Card>
      {page.status === 'ready' ? (
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">阅读历史</h2>
          {page.data.sessions.length ? (
            <ul className="divide-y divide-fr-border">
              {page.data.sessions.map((session) => (
                <li key={session.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 rounded-md px-2 py-3 text-left hover:bg-fr-subtle sm:px-3"
                    onClick={() => onSelect(session.id)}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium break-words">{session.title}</span>
                      <span className="block text-xs leading-relaxed break-words text-fr-secondary tabular-nums">
                        {session.domain} · {formatDateTime(session.startedAt)}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-fr-secondary tabular-nums">
                      <span className="block">{formatPercent(session.progressRatio)} 已读</span>
                      <span className="block">{formatDuration(session.focusedMs)} 专注</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-fr-muted" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fr-secondary" role="status">
              这个时段没有符合筛选条件的会话。
            </p>
          )}
          {(cursors.length > 0 || page.data.next) && (
            <div
              className="flex flex-wrap items-center gap-2"
              aria-label="阅读历史分页"
              role="group"
            >
              <Button
                variant="secondary"
                disabled={!cursors.length}
                onClick={() => setCursors((items) => items.slice(0, -1))}
              >
                上一页
              </Button>
              <span className="px-1 text-sm text-fr-secondary tabular-nums">
                第 {cursors.length + 1} 页
              </span>
              <Button
                variant="secondary"
                disabled={!page.data.next}
                onClick={() => {
                  const next = page.data.next;
                  if (next) setCursors((items) => [...items, next]);
                }}
              >
                下一页
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <DashboardPending retry={page.status === 'error' ? page.retry : undefined} />
      )}
    </div>
  );
}
