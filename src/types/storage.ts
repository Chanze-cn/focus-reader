import type {
  AttentionState,
  ComprehensionScore,
  ContentMode,
  DiagnosticEventType,
  SessionStatus,
  TriggerMode,
  WordUnit,
} from './domain';

export interface ReadingSession {
  id: string;
  url: string;
  title: string;
  domain: string;
  dateKey: string;
  startedAt: number;
  endedAt: number | null;
  status: SessionStatus;
  triggerMode: TriggerMode;

  totalWords: WordUnit;
  cjkCharCount: number;
  latinWordCount: number;
  baselineWpmAtStart: number;
  estimatedDurationMs: number;

  elapsedMs: number;
  tabVisibleMs: number;
  focusedMs: number;
  skimmingMs: number;
  stalledMs: number;
  distractedMs: number;
  focusRate: number;

  readWords: WordUnit;
  focusedReadWords: WordUnit;
  progressRatio: number;
  maxScrollRatio: number;
  rawWpm: number | null;
  focusedWpm: number | null;
  comprehensionScore: ComprehensionScore | null;
  effectiveWpm: number | null;

  regressionCount: number;
  stallCount: number;
  tabSwitchCount: number;
  isPacerUsed: boolean;
  pacerTargetWpm: number | null;
  contentMode?: ContentMode;
}

export interface AttentionSlice {
  id?: number;
  sessionId: string;
  startOffsetMs: number;
  endOffsetMs: number;
  state: AttentionState;
  wordsReadDelta: WordUnit;
}

export interface DiagnosticEvent {
  id?: number;
  sessionId: string;
  offsetMs: number;
  type: DiagnosticEventType;
  paragraphIndex: number | null;
  paragraphPreview: string | null;
  durationMs: number | null;
}

export type AttentionSliceInput = Omit<AttentionSlice, 'id' | 'sessionId'>;
export type DiagnosticEventInput = Omit<DiagnosticEvent, 'id' | 'sessionId'>;

export interface DailyStat {
  dateKey: string;
  sessionCount: number;
  completedCount: number;
  totalReadWords: WordUnit;
  totalTabVisibleMs: number;
  totalFocusedMs: number;
  avgFocusRate: number;
  medianFocusedWpm: number | null;
  medianEffectiveWpm: number | null;
  avgEffectiveWpm?: number | null;
  totalRegressions: number;
  regressionsPer1kWords: number;
  pacerSessionCount: number;
}

export type TodaySummary = Pick<
  DailyStat,
  'dateKey' | 'totalFocusedMs' | 'totalReadWords' | 'avgFocusRate'
> & { avgEffectiveWpm: number | null };

export const THEMES = ['light', 'warm-paper', 'dark', 'system'] as const;
export const HUD_POSITIONS = ['bottom-right', 'top-right', 'bottom-left'] as const;
export type HudPosition = (typeof HUD_POSITIONS)[number];

export interface UserSettings {
  schemaVersion: 1;
  theme: (typeof THEMES)[number];
  baselineWpm: number;
  autoAdaptBaseline: boolean;
  dailyFocusGoalMinutes: number;
  minArticleWords: number;

  defaultTriggerMode: 'AUTO' | 'MANUAL_ONLY';
  showTopProgressBar: boolean;
  hudDefaultPosition: HudPosition;
  hudSitePositions: Readonly<Partial<Record<string, HudPosition>>>;
  hudDefaultCollapsed: boolean;
  enablePostReadRatingPrompt: boolean;

  rulerDefaultEnabled: boolean;
  rulerHeightPx: number;
  rulerDimOpacity: number;
  cleanTypographyDefaultEnabled: boolean;
  cleanLineHeight: number;
  cleanLetterSpacingEm: number;
  pacerStepIncrementRatio: number;
  pacerAutoScroll: boolean;
}

export interface HudSettingsPatch {
  position?: HudPosition;
  showTopProgressBar?: boolean;
  rulerHeightPx?: number;
}

export type SiteRulePolicy = 'FORCE_ALLOW' | 'BLOCK';

export interface SiteRule {
  id: string;
  pattern: string;
  policy: SiteRulePolicy;
  createdAt: number;
  note?: string;
}

export interface FocusReaderBackupPayloadV1 {
  app: 'focus-reader';
  backupSchemaVersion: 1;
  exportedAt: string;
  userSettings: UserSettings;
  siteRules: SiteRule[];
  data: {
    sessions: ReadingSession[];
    attentionSlices: AttentionSlice[];
    diagnosticEvents: DiagnosticEvent[];
    dailyStats: DailyStat[];
  };
}
