import type {
  ComprehensionScore,
  ContentMode,
  InPageAssistState,
  LiveSessionSnapshot,
} from './domain';
import type {
  AttentionSliceInput,
  DiagnosticEventInput,
  HudSettingsPatch,
  ReadingSession,
  TodaySummary,
  UserSettings,
} from './storage';

export type MessageResult<T> = { ok: true; data: T } | { ok: false; error: string };
type EmptyPayload = Record<string, never>;

export interface OpenDashboardPayload {
  route?: string;
  sessionId?: string;
}

export interface DynamicArticleMeta {
  title: string;
  totalWords: number;
  cjkCharCount: number;
  latinWordCount: number;
  estimatedDurationMs: number;
  contentMode: ContentMode;
}

export type SessionStartPayload = {
  sessionId: string;
  startedAt?: number;
  baselineWpmAtStart?: number;
} & Pick<
  ReadingSession,
  | 'url'
  | 'title'
  | 'domain'
  | 'totalWords'
  | 'cjkCharCount'
  | 'latinWordCount'
  | 'estimatedDurationMs'
  | 'triggerMode'
  | 'isPacerUsed'
> &
  Partial<Pick<ReadingSession, 'contentMode'>>;

export interface SessionHeartbeatPayload {
  sessionId: string;
  sessionStart?: SessionStartPayload;
  articleMeta?: DynamicArticleMeta;
  pacerTargetWpm?: number;
  status?: 'ACTIVE' | 'PAUSED';
  counters: Pick<
    ReadingSession,
    | 'elapsedMs'
    | 'tabVisibleMs'
    | 'focusedMs'
    | 'skimmingMs'
    | 'stalledMs'
    | 'distractedMs'
    | 'readWords'
    | 'progressRatio'
    | 'maxScrollRatio'
    | 'regressionCount'
    | 'stallCount'
  > &
    Partial<Pick<ReadingSession, 'focusedReadWords' | 'tabSwitchCount'>>;
  newSlices: AttentionSliceInput[];
  newDiagnostics: DiagnosticEventInput[];
}

export interface SessionEndPayload {
  sessionId: string;
  finalHeartbeat?: Omit<SessionHeartbeatPayload, 'sessionId'>;
}

export interface SessionRatingPayload {
  sessionId: string;
  comprehensionScore: ComprehensionScore;
  heartbeat?: Omit<SessionHeartbeatPayload, 'sessionId'>;
}

interface BgMessageMap {
  PING: { payload: EmptyPayload; response: { pong: true } };
  OPEN_DASHBOARD: { payload: OpenDashboardPayload; response: { tabId: number } };
  RECONCILE_STALE_SESSIONS: { payload: EmptyPayload; response: null };
  GET_TODAY_SUMMARY: { payload: EmptyPayload; response: TodaySummary };
  SESSION_START: {
    payload: SessionStartPayload;
    response: { baselineWpm: number; settings: UserSettings };
  };
  SESSION_HEARTBEAT: { payload: SessionHeartbeatPayload; response: null };
  SESSION_SUBMIT_RATING: {
    payload: SessionRatingPayload;
    response: { effectiveWpm: number | null };
  };
  SESSION_END: {
    payload: SessionEndPayload;
    response: null;
  };
  GET_ACTIVE_TAB_STATUS: { payload: EmptyPayload; response: ActiveTabStatus };
  UPDATE_HUD_SETTINGS: { payload: HudSettingsPatch; response: null };
}

export interface ActiveTabStatus {
  isArticle: boolean;
  snapshot: LiveSessionSnapshot | null;
  assist: InPageAssistState;
}

export type InPageAssistPatch = Partial<Omit<InPageAssistState, 'pacerTargetWpm'>> & {
  pacerTargetWpm?: number;
};

export type ManualTrackingAction = 'START' | 'PAUSE' | 'RESUME' | 'STOP' | 'RESCAN';

interface TabMessageMap {
  GET_ACTIVE_TAB_STATUS: { payload: EmptyPayload; response: ActiveTabStatus };
  SITE_RULE_UPDATED: { payload: EmptyPayload; response: ActiveTabStatus };
  MANUAL_TOGGLE_TRACKING: {
    payload: { action: ManualTrackingAction };
    response: ActiveTabStatus;
  };
  UPDATE_INPAGE_ASSIST: {
    payload: InPageAssistPatch;
    response: InPageAssistState;
  };
}

export type BgMessageType = keyof BgMessageMap;
export type BgRequest<K extends BgMessageType = BgMessageType> = {
  [Type in K]: { type: Type; payload: BgMessageMap[Type]['payload'] };
}[K];
export type BgResponse<K extends BgMessageType> = BgMessageMap[K]['response'];

export type TabMessageType = keyof TabMessageMap;
export type TabRequest<K extends TabMessageType = TabMessageType> = {
  [Type in K]: { type: Type; payload: TabMessageMap[Type]['payload'] };
}[K];
export type TabResponse<K extends TabMessageType> = TabMessageMap[K]['response'];
