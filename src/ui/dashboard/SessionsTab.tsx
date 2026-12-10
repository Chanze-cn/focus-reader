import { SegmentedControl } from '@/ui/primitives/SegmentedControl';
import { Select } from '@/ui/primitives/Select';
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
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';
import { Card } from '@/ui/primitives/Card';
import { formatDuration } from '@/utils/format';
import { DashboardPending } from './DashboardStatus';
import { formatDateTime, formatPercent } from './format-dashboard';
import { SessionDetailPanel } from './SessionDetailPanel';

type Filters = Pick<SessionPageQuery, 'domain' | 'completion' | 'pacer'>;

const COMPLETION = [
  { value: 'all', label: '全部' },
  { value: 'finished', label: '已读完' },
  { value: 'unfinished', label: '未读完' },
] as const;
const PACER = [
  { value: 'all', label: '全部' },
  { value: 'used', label: '使用过' },
  { value: 'unused', label: '未使用' },
] as const;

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
        <Select
          label="站点"
          className="w-56"
          value={filters.domain}
          options={[
            { value: '', label: '全部站点' },
            ...Array.from(new Set([...domains, filters.domain]))
              .filter(Boolean)
              .map((domain) => ({ value: domain, label: domain })),
          ]}
          onChange={(domain) => filter({ domain })}
        />
        <SegmentedControl
          label="阅读完成度"
          value={filters.completion}
          options={COMPLETION}
          onChange={(completion) => filter({ completion })}
        />
        <SegmentedControl
          label="Pacer 训练"
          value={filters.pacer}
          options={PACER}
          onChange={(pacer) => filter({ pacer })}
        />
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
                      <span className="flex flex-wrap items-center gap-2 font-medium break-words">
                        <span>{session.title}</span>
                        {session.contentMode === 'DYNAMIC' && (
                          <Badge tone="focused" className="shrink-0">
                            动态学习
                          </Badge>
                        )}
                      </span>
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
