import type { ReactElement } from 'react';
import { ArrowUpRight, Gauge, Pause, Play, RefreshCw, ScanLine, Type } from 'lucide-react';
import type { EffectiveTriggerPolicy } from '@/core/site-rules/rule-matcher';
import type { PopupPage } from '@/hooks/use-popup-controller';
import type { InPageAssistPatch } from '@/types/messaging';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';
import { Card } from '@/ui/primitives/Card';
import { ProgressBar } from '@/ui/primitives/ProgressBar';
import { READING_STATE_LABELS } from '@/ui/reading-state';
import { cn } from '@/utils/cn';
import { formatDuration, formatEstimatedDuration, formatWordCount } from '@/utils/format';

const ASSIST_OPTIONS = [
  ['rulerEnabled', '高亮尺', ScanLine],
  ['cleanTypographyEnabled', '排版净化', Type],
  ['pacerEnabled', '配速训练', Gauge],
] as const;

const ATTENTION_TONES = {
  FOCUSED: 'focused',
  SKIMMING: 'skimming',
  STALLED: 'stalled',
  DISTRACTED: 'neutral',
} as const;

interface ActiveTabCardProps {
  page: PopupPage;
  policy: EffectiveTriggerPolicy;
  pending: boolean;
  onToggleTracking: (action: 'START' | 'PAUSE' | 'RESUME' | 'RESCAN') => void;
  onAssistChange: (patch: InPageAssistPatch) => void;
  onReview: (sessionId: string) => void;
  onReload: () => void;
}

function inactiveMessage(page: PopupPage, policy: EffectiveTriggerPolicy): string {
  switch (page.kind) {
    case 'loading':
      return '正在读取当前页面…';
    case 'unavailable':
      return '暂时无法读取当前标签页。';
    case 'unsupported':
      return '浏览器系统页面无法启用阅读助手。可在看板查看历史数据。';
    case 'needs-reload':
      return '当前页尚未连接阅读助手。刷新页面后即可启用阅读监控。';
    case 'disconnected':
      return '暂时无法连接阅读助手，正在重试。';
    case 'ready':
      if (policy === 'BLOCK') return '此站的阅读监控已禁用。';
      if (policy === 'MANUAL_WAIT') return '当前为手动模式，可在此页开启阅读监控。';
      return '当前页面未自动开启阅读监控，可能是正文较短或未识别到文章。';
  }
}

export function ActiveTabCard({
  page,
  policy,
  pending,
  onToggleTracking,
  onAssistChange,
  onReview,
  onReload,
}: ActiveTabCardProps): ReactElement {
  const snapshot = page.kind === 'ready' ? page.status.snapshot : null;
  if (page.kind !== 'ready' || !snapshot || snapshot.status === 'COMPLETED' || policy === 'BLOCK') {
    return (
      <Card aria-labelledby="fr-popup-page-title" className="space-y-2">
        <h2 id="fr-popup-page-title" className="text-sm font-semibold">
          本页阅读
        </h2>
        <p className="text-sm leading-relaxed text-fr-secondary" role="status">
          {inactiveMessage(page, policy)}
        </p>
        {page.kind === 'needs-reload' && (
          <Button variant="secondary" disabled={pending} onClick={onReload}>
            刷新当前页
          </Button>
        )}
        {page.kind === 'ready' && policy !== 'BLOCK' && (
          <Button disabled={pending} onClick={() => onToggleTracking('START')}>
            <Play className="size-4" aria-hidden="true" />
            在此页手动开启阅读监控
          </Button>
        )}
      </Card>
    );
  }

  const { assist } = page.status;
  const paused = snapshot.status === 'PAUSED';
  const state = paused ? 'DISTRACTED' : snapshot.currentState;
  const progress = Math.round(snapshot.progressRatio * 100);
  const focusRate = Math.round(snapshot.focusRate * 100);
  const TrackingIcon = paused ? Play : Pause;

  return (
    <Card aria-labelledby="fr-popup-page-title" className="space-y-2">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="fr-popup-page-title"
            title={snapshot.title}
            className="min-w-0 truncate text-base font-semibold leading-tight"
          >
            {snapshot.title}
          </h2>
          <Badge tone={ATTENTION_TONES[state]} className="shrink-0">
            {READING_STATE_LABELS[paused ? 'PAUSED' : state]}
          </Badge>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs text-fr-secondary tabular-nums">
          <div className="flex min-w-0 items-center gap-1.5">
            <span>{formatWordCount(snapshot.totalWords)} 字</span>
            <span aria-hidden="true">·</span>
            <span>{formatEstimatedDuration(snapshot.estimatedDurationMs)}</span>
            {snapshot.contentMode === 'DYNAMIC' && (
              <Badge tone="focused" className="shrink-0">
                动态对话
              </Badge>
            )}
          </div>
          <Button
            variant="secondary"
            disabled={pending}
            className="min-h-6 shrink-0 gap-1 px-2 py-0.5 text-xs text-fr-secondary hover:text-fr-accent"
            onClick={() => onToggleTracking('RESCAN')}
          >
            <RefreshCw className="size-3" aria-hidden="true" />
            重扫正文
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <ProgressBar label="阅读覆盖进度" value={progress} state={state} className="h-1" />
          <span
            aria-hidden="true"
            className="w-[4ch] shrink-0 text-right text-xs text-fr-secondary tabular-nums"
          >
            {progress}%
          </span>
        </div>
      </div>

      <dl className="grid grid-cols-2 items-center gap-x-3 gap-y-1 border-y border-fr-border py-2 tabular-nums">
        <div>
          <dt className="text-xs text-fr-secondary">实际专注</dt>
          <dd className="text-base leading-tight font-semibold">
            {formatDuration(snapshot.focusedMs)}
          </dd>
        </div>
        <div className="relative pr-11">
          <dt className="text-xs text-fr-secondary">页面停留</dt>
          <dd className="text-base leading-tight font-semibold">
            {formatDuration(snapshot.tabVisibleMs)}
            <span
              role="meter"
              aria-label="本页专注率"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={focusRate}
              title={`本页专注率 ${focusRate}%`}
              className="absolute right-0 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full"
              style={{
                background: `conic-gradient(var(--fr-state-focused) ${focusRate}%, var(--fr-bg-subtle) 0)`,
              }}
            >
              <span className="grid size-8 place-items-center rounded-full bg-fr-surface text-[10px] leading-none font-semibold">
                {focusRate}%
              </span>
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-fr-secondary">当前字速</dt>
          <dd className="text-base leading-tight font-semibold">
            {snapshot.currentWpm === null
              ? '测速中'
              : `${formatWordCount(snapshot.currentWpm)} 字/分`}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-fr-secondary">向上回读</dt>
          <dd className="text-base leading-tight font-semibold">
            {formatWordCount(snapshot.regressionCount)} 次
          </dd>
        </div>
      </dl>

      <div className="flex gap-2">
        <Button
          className="min-h-8 flex-1 px-2 py-1"
          disabled={pending}
          onClick={() => onToggleTracking(paused ? 'RESUME' : 'PAUSE')}
        >
          <TrackingIcon className="size-4" aria-hidden="true" />
          {paused ? '继续阅读' : '暂停阅读'}
        </Button>
        <Button
          variant="secondary"
          className="min-h-8 flex-1 px-2 py-1"
          disabled={pending}
          onClick={() => onReview(snapshot.sessionId)}
        >
          查看本篇复盘
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <div role="group" aria-label="阅读辅助" className="grid grid-cols-3 gap-2">
        {ASSIST_OPTIONS.map(([key, label, Icon]) => (
          <Button
            key={key}
            variant="secondary"
            aria-pressed={assist[key]}
            disabled={pending}
            className={cn(
              'min-h-8 gap-1 px-1 py-1 text-xs',
              assist[key] &&
                'border-transparent bg-fr-focused-soft text-fr-accent hover:bg-fr-focused-soft',
            )}
            onClick={() => onAssistChange({ [key]: !assist[key] })}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </Button>
        ))}
      </div>
    </Card>
  );
}
