import { AlertBanner } from '@/ui/primitives/AlertBanner';
import { ConfirmDialog } from '@/ui/primitives/ConfirmDialog';
import { useState, type ReactElement } from 'react';
import { ArrowUpRight, Star } from 'lucide-react';
import { buildSessionTimeline } from '@/core/analytics/session-timeline';
import { sendToBackground } from '@/messaging/bus';
import {
  deleteSession,
  getSession,
  isStaleSession,
  type SessionDetail,
} from '@/storage/repositories/session-repo';
import type { ComprehensionScore } from '@/types/domain';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';
import { Card } from '@/ui/primitives/Card';
import { cn } from '@/utils/cn';
import { formatDuration } from '@/utils/format';
import { AttentionTimelineBar } from './AttentionTimelineBar';
import { formatDateTime, formatDecimal, formatOffset } from './format-dashboard';

const SCORES: readonly ComprehensionScore[] = [1, 2, 3, 4, 5];

export function SessionReview({
  detail,
  onClose,
}: {
  detail: SessionDetail;
  onClose: () => void;
}): ReactElement {
  const { session, slices, events } = detail;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>();
  const timeline = buildSessionTimeline(session.elapsedMs, slices, events);
  const stalls = events.filter(({ type }) => type === 'STALL');
  const canOpen = URL.canParse(session.url) && /^https?:$/i.test(new URL(session.url).protocol);
  const durations = [
    { label: '预估阅读', ms: session.estimatedDurationMs, color: 'bg-fr-skimming' },
    { label: '实际专注', ms: session.focusedMs, color: 'bg-fr-focused' },
    { label: '页面停留', ms: session.tabVisibleMs, color: 'bg-fr-distracted' },
  ];
  const maxMs = Math.max(1, ...durations.map(({ ms }) => ms));
  const canDelete = session.status === 'COMPLETED' || isStaleSession(session);

  async function rate(score: ComprehensionScore): Promise<void> {
    setBusy(true);
    setFeedback(undefined);
    const reply = await sendToBackground({
      type: 'SESSION_SUBMIT_RATING',
      payload: { sessionId: session.id, comprehensionScore: score },
    });
    setFeedback(
      reply.ok
        ? { error: false, text: '理解度评分已保存。' }
        : { error: true, text: '暂时无法保存评分，请重试。' },
    );
    setBusy(false);
  }

  async function remove(): Promise<void> {
    setBusy(true);
    setFeedback(undefined);
    try {
      if (session.status !== 'COMPLETED') {
        const result = await sendToBackground({ type: 'RECONCILE_STALE_SESSIONS', payload: {} });
        if (!result.ok) throw new Error(result.error);
      }
      const deleted = await deleteSession(session.id, { completedOnly: true });
      if (!deleted && (await getSession(session.id))) {
        setFeedback({ error: true, text: '会话仍关联阅读标签页，结束后可删除。' });
        setConfirmDelete(false);
        return;
      }
      onClose();
    } catch {
      setFeedback({ error: true, text: '暂时无法删除这条记录，请重试。' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card className="space-y-5 p-5 sm:p-6">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="break-words text-sm text-fr-secondary tabular-nums">
              {session.domain} · {formatDateTime(session.startedAt)}
            </p>
            {session.contentMode === 'DYNAMIC' && <Badge tone="focused">动态学习</Badge>}
          </div>
          <h2 className="text-xl leading-snug font-semibold break-words sm:text-2xl">
            {session.title}
          </h2>
          {canOpen && (
            <a
              href={session.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-fr-accent hover:underline"
            >
              打开原文 <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
          )}
        </div>
        <dl className="grid gap-4 tabular-nums sm:grid-cols-3">
          {durations.map(({ label, ms, color }) => (
            <div key={label} className="space-y-2">
              <dt className="text-sm text-fr-secondary">{label}</dt>
              <dd className="space-y-2">
                <span className="block text-lg leading-tight font-semibold">
                  {formatDuration(ms)}
                </span>
                <div className="h-1.5 overflow-hidden rounded-full bg-fr-subtle" aria-hidden="true">
                  <div
                    className={cn('h-full rounded-full', color)}
                    style={{ width: `${(100 * ms) / maxMs}%` }}
                  />
                </div>
              </dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="font-semibold">专注时间轴</h2>
        <AttentionTimelineBar timeline={timeline} />
      </Card>
      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="font-semibold">卡顿段落</h2>
        {stalls.length ? (
          <ul className="divide-y divide-fr-border">
            {stalls.map(({ id, offsetMs, paragraphIndex, paragraphPreview, durationMs }) => (
              <li
                key={id ?? `${offsetMs}-${paragraphIndex}`}
                className="space-y-1 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex flex-wrap justify-between gap-x-4 text-sm tabular-nums">
                  <span className="font-medium">
                    {paragraphIndex === null ? '段落位置未知' : `第 ${paragraphIndex + 1} 段`}
                  </span>
                  <span className="text-fr-secondary">
                    {formatOffset(offsetMs)}
                    {durationMs === null ? '' : ` · 停留 ${formatDuration(durationMs)}`}
                  </span>
                </div>
                {paragraphPreview && (
                  <p className="max-w-[65ch] text-sm leading-relaxed break-words text-fr-secondary">
                    {paragraphPreview}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fr-secondary">这篇会话没有记录到卡顿段落。</p>
        )}
      </Card>
      <Card className="space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">理解度评分</h2>
          <p className="text-sm text-fr-secondary tabular-nums">
            {session.effectiveWpm === null
              ? '暂无有效字速'
              : `有效字速 ${formatDecimal(session.effectiveWpm)} 字/分`}
          </p>
        </div>
        <div role="group" aria-label="理解度评分" className="flex flex-wrap items-center gap-1.5">
          {SCORES.map((score) => (
            <button
              key={score}
              type="button"
              aria-label={`${score} 星`}
              aria-pressed={session.comprehensionScore === score}
              disabled={busy}
              onClick={() => void rate(score)}
              className="grid size-10 place-items-center rounded-md border border-fr-border text-fr-accent hover:bg-fr-subtle disabled:opacity-60"
            >
              <Star
                className={cn(
                  'size-4',
                  score <= (session.comprehensionScore ?? 0) && 'fill-current',
                )}
                aria-hidden="true"
              />
            </button>
          ))}
          <span className="ml-2 text-sm text-fr-secondary tabular-nums">
            {session.comprehensionScore === null
              ? '未评理解度'
              : `已评 ${session.comprehensionScore} 星`}
          </span>
        </div>
        {feedback && (
          <AlertBanner tone={feedback.error ? 'warning' : 'success'}>{feedback.text}</AlertBanner>
        )}
      </Card>
      <div className="flex flex-wrap items-center gap-3">
        <ConfirmDialog
          open={confirmDelete}
          title="删除阅读记录"
          description="确定删除这条阅读记录和时间轴？"
          confirmLabel="确认删除"
          tone="warning"
          busy={busy}
          onConfirm={() => {
            setConfirmDelete(false);
            void remove();
          }}
          onCancel={() => setConfirmDelete(false)}
        />
        <Button
          variant="secondary"
          disabled={busy || !canDelete}
          onClick={() => setConfirmDelete(true)}
        >
          删除记录
        </Button>
        {!canDelete && <span className="text-sm text-fr-secondary">会话结束后可删除。</span>}
      </div>
    </>
  );
}
