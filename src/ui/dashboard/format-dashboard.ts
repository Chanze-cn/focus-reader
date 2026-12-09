import type { AttentionState, DiagnosticEventType } from '@/types/domain';

const decimal = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });
const dateTime = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });

export const ATTENTION_LABELS: Record<AttentionState, string> = {
  FOCUSED: '专注',
  SKIMMING: '扫读',
  STALLED: '卡顿',
  DISTRACTED: '分心',
};

export const ATTENTION_COLORS: Record<AttentionState, string> = {
  FOCUSED: 'var(--fr-state-focused)',
  SKIMMING: 'var(--fr-state-skimming)',
  STALLED: 'var(--fr-state-stalled)',
  DISTRACTED: 'var(--fr-state-distracted)',
};

export const EVENT_LABELS: Record<DiagnosticEventType, string> = {
  REGRESSION: '向上回读',
  STALL: '段落卡顿',
  TAB_SWITCH: '切出标签页',
};

export function formatDecimal(value: number | null): string {
  return value === null ? '—' : decimal.format(value);
}

export function formatPercent(value: number | null): string {
  return value === null ? '—' : `${decimal.format(value * 100)}%`;
}

export function formatDateTime(timestamp: number): string {
  return dateTime.format(timestamp);
}

export function shortDate(dateKey: string): string {
  const [, month, day] = dateKey.split('-');
  return `${Number(month)}/${Number(day)}`;
}

export function formatOffset(ms: number): string {
  const totalSeconds = Math.floor(ms / 1_000);
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}
