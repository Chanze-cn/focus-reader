import { z } from 'zod';
import { ATTENTION_STATES, CONTENT_MODES } from '@/types/domain';
import { HUD_POSITIONS, THEMES } from '@/types/storage';
import { PREFERENCE_LIMITS } from './settings-store';

const id = z.string().refine((value) => value.trim().length > 0);
const rowId = z.number().int().positive().optional();
const nonnegative = z.number().nonnegative();
const timestamp = nonnegative.max(8.64e15);
const ratio = nonnegative.max(1);
const nullableNumber = nonnegative.nullable();
const dateKey = z.iso.date();
const position = z.enum(HUD_POSITIONS);

function range([minimum, maximum]: readonly [number, number]): z.ZodNumber {
  return z.number().min(minimum).max(maximum);
}

const settingsSchema = z.strictObject({
  schemaVersion: z.literal(1),
  theme: z.enum(THEMES),
  baselineWpm: range(PREFERENCE_LIMITS.baselineWpm),
  autoAdaptBaseline: z.boolean(),
  dailyFocusGoalMinutes: z.number().min(1),
  minArticleWords: z.number().min(1),
  defaultTriggerMode: z.enum(['AUTO', 'MANUAL_ONLY']),
  showTopProgressBar: z.boolean(),
  hudDefaultPosition: position,
  hudSitePositions: z.record(id, position),
  hudDefaultCollapsed: z.boolean(),
  enablePostReadRatingPrompt: z.boolean(),
  rulerDefaultEnabled: z.boolean(),
  rulerHeightPx: range(PREFERENCE_LIMITS.rulerHeightPx),
  rulerDimOpacity: range(PREFERENCE_LIMITS.rulerDimOpacity),
  cleanTypographyDefaultEnabled: z.boolean(),
  cleanLineHeight: range(PREFERENCE_LIMITS.cleanLineHeight),
  cleanLetterSpacingEm: range(PREFERENCE_LIMITS.cleanLetterSpacingEm),
  pacerStepIncrementRatio: range(PREFERENCE_LIMITS.pacerStepIncrementRatio),
  pacerAutoScroll: z.boolean(),
});

const siteRuleSchema = z.strictObject({
  id,
  pattern: id,
  policy: z.enum(['FORCE_ALLOW', 'BLOCK']),
  createdAt: z.number(),
  note: z.string().optional(),
});

const sessionSchema = z.strictObject({
  id,
  url: z.url({ protocol: /^https?$/ }).refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return !url.username && !url.password;
  }),
  title: z.string(),
  domain: id,
  dateKey,
  startedAt: timestamp,
  endedAt: timestamp.nullable(),
  status: z.enum(['ACTIVE', 'PAUSED', 'COMPLETED']),
  triggerMode: z.enum(['AUTO', 'MANUAL', 'WHITELIST']),
  totalWords: nonnegative,
  cjkCharCount: nonnegative,
  latinWordCount: nonnegative,
  baselineWpmAtStart: z.number().min(1),
  estimatedDurationMs: nonnegative,
  elapsedMs: nonnegative,
  tabVisibleMs: nonnegative,
  focusedMs: nonnegative,
  skimmingMs: nonnegative,
  stalledMs: nonnegative,
  distractedMs: nonnegative,
  focusRate: ratio,
  readWords: nonnegative,
  focusedReadWords: nonnegative,
  progressRatio: ratio,
  maxScrollRatio: ratio,
  rawWpm: nullableNumber,
  focusedWpm: nullableNumber,
  comprehensionScore: z.literal([1, 2, 3, 4, 5]).nullable(),
  effectiveWpm: nullableNumber,
  regressionCount: nonnegative,
  stallCount: nonnegative,
  tabSwitchCount: nonnegative,
  isPacerUsed: z.boolean().default(false),
  pacerTargetWpm: nullableNumber.default(null),
  contentMode: z.enum(CONTENT_MODES).optional(),
});

const attentionSliceSchema = z
  .strictObject({
    id: rowId,
    sessionId: id,
    startOffsetMs: nonnegative,
    endOffsetMs: nonnegative,
    state: z.enum(ATTENTION_STATES),
    wordsReadDelta: nonnegative,
  })
  .refine((slice) => slice.endOffsetMs > slice.startOffsetMs);

const diagnosticEventSchema = z.strictObject({
  id: rowId,
  sessionId: id,
  offsetMs: nonnegative,
  type: z.enum(['REGRESSION', 'STALL', 'TAB_SWITCH']),
  paragraphIndex: z.number().int().nonnegative().nullable(),
  paragraphPreview: z.string().nullable(),
  durationMs: nullableNumber,
});

const dailyStatSchema = z.strictObject({
  dateKey,
  sessionCount: nonnegative,
  completedCount: nonnegative,
  totalReadWords: nonnegative,
  totalTabVisibleMs: nonnegative,
  totalFocusedMs: nonnegative,
  avgFocusRate: ratio,
  medianFocusedWpm: nullableNumber,
  medianEffectiveWpm: nullableNumber,
  avgEffectiveWpm: nullableNumber.optional(),
  totalRegressions: nonnegative,
  regressionsPer1kWords: nonnegative,
  pacerSessionCount: nonnegative,
});

function unique(keys: (string | number | undefined)[]): boolean {
  const present = keys.filter((key) => key !== undefined);
  return new Set(present).size === present.length;
}

export const backupSchema = z.strictObject({
  app: z.literal('focus-reader'),
  backupSchemaVersion: z.literal(1),
  exportedAt: z.iso.datetime({ offset: true }),
  userSettings: settingsSchema,
  siteRules: z.array(siteRuleSchema).refine((rules) => unique(rules.map(({ id }) => id))),
  data: z
    .strictObject({
      sessions: z.array(sessionSchema),
      attentionSlices: z.array(attentionSliceSchema),
      diagnosticEvents: z.array(diagnosticEventSchema),
      dailyStats: z.array(dailyStatSchema),
    })
    .superRefine(({ sessions, attentionSlices, diagnosticEvents, dailyStats }, ctx) => {
      const sessionIds = new Set(sessions.map(({ id }) => id));
      const foreignKeysValid = (rows: { sessionId: string }[]): boolean =>
        rows.every(({ sessionId }) => sessionIds.has(sessionId));

      const checks = [
        ['sessions', sessionIds.size === sessions.length],
        [
          'attentionSlices',
          unique(attentionSlices.map(({ id }) => id)) && foreignKeysValid(attentionSlices),
        ],
        [
          'diagnosticEvents',
          unique(diagnosticEvents.map(({ id }) => id)) && foreignKeysValid(diagnosticEvents),
        ],
        ['dailyStats', unique(dailyStats.map(({ dateKey }) => dateKey))],
      ] as const;
      for (const [table, valid] of checks) {
        if (!valid)
          ctx.addIssue({ code: 'custom', path: [table], message: 'Duplicate or orphaned record' });
      }
    }),
});
