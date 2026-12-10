export const ATTENTION_STATES = ['FOCUSED', 'SKIMMING', 'STALLED', 'DISTRACTED'] as const;
export type AttentionState = (typeof ATTENTION_STATES)[number];
export const CONTENT_MODES = ['STATIC', 'DYNAMIC'] as const;
export type ContentMode = (typeof CONTENT_MODES)[number];

export type WordUnit = number;
export type SessionStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED';
export type TriggerMode = 'AUTO' | 'MANUAL' | 'WHITELIST';
export type ComprehensionScore = 1 | 2 | 3 | 4 | 5;
export type DiagnosticEventType = 'REGRESSION' | 'STALL' | 'TAB_SWITCH';

export interface ParagraphMeta {
  index: number;
  element: HTMLElement;
  wordCount: WordUnit;
  isCodeBlock: boolean;
  expectedReadMs: number;
  previewText: string;
}

export interface LiveSessionSnapshot {
  sessionId: string;
  status: SessionStatus;
  currentState: AttentionState;
  title: string;
  totalWords: WordUnit;
  readWords: WordUnit;
  progressRatio: number;
  maxScrollRatio: number;
  estimatedDurationMs: number;
  remainingEstimatedMs: number;
  elapsedMs: number;
  tabVisibleMs: number;
  focusedMs: number;
  skimmingMs: number;
  stalledMs: number;
  distractedMs: number;
  focusRate: number;
  currentWpm: number | null;
  regressionCount: number;
  stallCount: number;
  comprehensionScore: ComprehensionScore | null;
  contentMode: ContentMode;
  dynamicWordDelta: WordUnit;
}

export interface InPageAssistState {
  rulerEnabled: boolean;
  cleanTypographyEnabled: boolean;
  pacerEnabled: boolean;
  pacerTargetWpm: number | null;
  hudCollapsed: boolean;
}
