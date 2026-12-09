import type { AttentionState } from '@/types/domain';

export const READING_STATE_LABELS = {
  FOCUSED: '专注中',
  SKIMMING: '扫读中',
  STALLED: '卡顿提醒',
  DISTRACTED: '暂离中',
  PAUSED: '已暂停',
} satisfies Record<AttentionState | 'PAUSED', string>;
