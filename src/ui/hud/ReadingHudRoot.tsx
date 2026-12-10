import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from 'react';
import { detectAndExtractArticle } from '@/core/detector/article-detector';
import { calculateRecommendedPacerWpm, clampPacerWpm } from '@/core/pacer/pacer-engine';
import { usePacerPlayback, type PacerSession } from '@/hooks/use-pacer-playback';
import { useRulerHeight } from '@/hooks/use-ruler-height';
import { useCleanTypography } from '@/ui/assist/clean-typography';
import { PacerControls, PacerOverlay, PacerReviewPrompt } from '@/ui/assist/PacerOverlay';
import { ReadingRuler, RulerHeightControl } from '@/ui/assist/ReadingRuler';
import type { SessionController } from '@/core/tracker/session-controller';
import { sendToBackground } from '@/messaging/bus';
import type { InPageControls } from '@/messaging/inpage-controls';
import type { HudPosition, HudSettingsPatch } from '@/types/storage';
import { ComprehensionPrompt } from './ComprehensionPrompt';
import { FloatingCapsule } from './FloatingCapsule';
import { HudDetails } from './HudDetails';
import { TopProgressBar } from './TopProgressBar';
import { useDynamicWordToast } from './use-dynamic-word-toast';
import { useHudDrag } from './use-hud-drag';

const POST_READ_PROGRESS = 0.85;
const POST_READ_BOTTOM_FOCUS_MS = 30_000;
const DARK_QUERY = '(prefers-color-scheme: dark)';

type HudSession = PacerSession &
  Pick<
    SessionController,
    | 'getSnapshot'
    | 'subscribeSnapshot'
    | 'pause'
    | 'resume'
    | 'submitRating'
    | 'effectiveWpmAtRating'
  > &
  Partial<Pick<SessionController, 'syncArticle'>>;

interface ReadingHudRootProps {
  controller: HudSession | null;
  controls: InPageControls;
}

function subscribeFullscreen(listener: () => void): () => void {
  document.addEventListener('fullscreenchange', listener, { passive: true });
  return () => document.removeEventListener('fullscreenchange', listener);
}

function subscribeColorScheme(listener: () => void): () => void {
  const media = window.matchMedia?.(DARK_QUERY);
  media?.addEventListener('change', listener);
  return () => media?.removeEventListener('change', listener);
}

function ReadingHudSession({
  controller,
  controls,
}: {
  controller: HudSession;
  controls: InPageControls;
}): ReactElement | null {
  const { settings, assist } = useSyncExternalStore(controls.subscribe, controls.getSnapshot);
  const [snapshot, setSnapshot] = useState(() => controller.getSnapshot());
  const fullscreen = useSyncExternalStore(subscribeFullscreen, () =>
    Boolean(document.fullscreenElement),
  );
  const systemDark = useSyncExternalStore(
    subscribeColorScheme,
    () => window.matchMedia?.(DARK_QUERY).matches ?? false,
  );
  const corner = useRef<HTMLDivElement>(null);
  const [minimized, setMinimized] = useState(false);
  const [prompt, setPrompt] = useState<'automatic' | 'manual' | null>(null);
  const [error, setError] = useState('');
  const prompted = useRef(false);
  const closePrompt = useCallback(() => setPrompt(null), []);
  const dynamicWordToast = useDynamicWordToast(snapshot.totalWords, snapshot.contentMode);
  const ruler = useRulerHeight(settings.rulerHeightPx);
  const { rootElement } = controller.article;
  const cleanTypographyActive =
    assist.cleanTypographyEnabled && !fullscreen && snapshot.status !== 'COMPLETED';
  const pacerSuspended = fullscreen || snapshot.status !== 'ACTIVE';
  const targetWpm = clampPacerWpm(
    assist.pacerTargetWpm ??
      calculateRecommendedPacerWpm(controller.baselineWpm, settings.pacerStepIncrementRatio),
  );
  const pacer = usePacerPlayback({
    controller,
    controls,
    enabled: assist.pacerEnabled && snapshot.status !== 'COMPLETED',
    targetWpm,
    autoScroll: settings.pacerAutoScroll,
    suspended: pacerSuspended,
  });

  useCleanTypography(rootElement, cleanTypographyActive, settings);
  useEffect(() => controller.subscribeSnapshot(setSnapshot), [controller]);

  const readyToRate =
    !fullscreen &&
    settings.enablePostReadRatingPrompt &&
    snapshot.contentMode !== 'DYNAMIC' &&
    snapshot.status === 'ACTIVE' &&
    snapshot.currentState !== 'DISTRACTED' &&
    snapshot.comprehensionScore === null &&
    (snapshot.progressRatio >= POST_READ_PROGRESS ||
      (snapshot.maxScrollRatio >= 1 && snapshot.focusedMs >= POST_READ_BOTTOM_FOCUS_MS));

  useEffect(() => {
    if (!readyToRate || prompted.current) return;
    prompted.current = true;
    setPrompt((current) => current ?? 'automatic');
  }, [readyToRate]);

  const hostname = window.location.hostname;
  const sitePosition = Object.hasOwn(settings.hudSitePositions, hostname)
    ? settings.hudSitePositions[hostname]
    : undefined;
  const position = sitePosition ?? settings.hudDefaultPosition;
  const compact = minimized && assist.hudCollapsed;
  const theme = settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme;

  async function saveSettings(patch: HudSettingsPatch): Promise<void> {
    setError('');
    const result = await sendToBackground({ type: 'UPDATE_HUD_SETTINGS', payload: patch });
    if (!result.ok) setError('暂时无法保存显示设置，请重试。');
  }

  function dock(next: HudPosition): void {
    if (next !== position) void saveSettings({ position: next });
  }

  const summaryActions = useHudDrag(corner, dock, () => {
    if (compact) setMinimized(false);
    else {
      setMinimized(false);
      controls.updateAssist({ hudCollapsed: !assist.hudCollapsed });
    }
  });

  function rescanArticle(): void {
    setError('');
    if (!controller.syncArticle) return;
    const next = detectAndExtractArticle(document, window.location.href, {
      baselineWpm: controller.baselineWpm,
      minArticleWords: settings.minArticleWords,
      forceManual: true,
    });
    if (!next.isArticle) {
      setError('暂未识别到可更新的正文内容。');
      return;
    }
    controller.syncArticle(next);
  }

  async function openDashboard(): Promise<void> {
    setError('');
    const result = await sendToBackground({
      type: 'OPEN_DASHBOARD',
      payload: { route: 'sessions', sessionId: snapshot.sessionId },
    });
    if (!result.ok) setError('暂时无法打开看板，请重试。');
  }

  if (snapshot.status === 'COMPLETED') return null;
  const state = snapshot.status === 'PAUSED' ? 'DISTRACTED' : snapshot.currentState;
  return (
    <div className="fr-hud tabular-nums" data-theme={theme} data-state={state} hidden={fullscreen}>
      {assist.rulerEnabled && !fullscreen && (
        <ReadingRuler heightPx={ruler.heightPx} dimOpacity={settings.rulerDimOpacity} />
      )}
      {assist.pacerEnabled && <PacerOverlay ref={pacer.overlay} />}
      {settings.showTopProgressBar && (
        <TopProgressBar
          progressRatio={snapshot.progressRatio}
          maxScrollRatio={snapshot.maxScrollRatio}
        />
      )}
      <div className="fr-hud-corner" data-position={position} ref={corner}>
        <FloatingCapsule
          snapshot={snapshot}
          collapsed={assist.hudCollapsed}
          minimized={compact}
          dynamicWordToast={dynamicWordToast}
          pacerMode={assist.pacerEnabled ? (pacerSuspended ? 'paused' : pacer.mode) : undefined}
          pacerTargetWpm={targetWpm}
          topDocked={position === 'top-right'}
          onMinimize={() => {
            controls.updateAssist({ hudCollapsed: true });
            setMinimized(true);
          }}
          summaryActions={summaryActions}
          details={
            <HudDetails
              snapshot={snapshot}
              assist={assist}
              position={position}
              showTopProgressBar={settings.showTopProgressBar}
              onToggleTracking={() => {
                if (snapshot.status === 'PAUSED') controller.resume();
                else controller.pause();
              }}
              onAssistChange={controls.updateAssist}
              assistOptions={
                <>
                  {assist.rulerEnabled && (
                    <RulerHeightControl
                      heightPx={ruler.heightPx}
                      onHeightChange={ruler.onHeightChange}
                    />
                  )}
                  {assist.pacerEnabled && (
                    <PacerControls
                      targetWpm={targetWpm}
                      mode={pacer.mode}
                      suspended={pacerSuspended}
                      onAdjustWpm={(delta) =>
                        controls.updateAssist({ pacerTargetWpm: clampPacerWpm(targetWpm + delta) })
                      }
                      onTogglePause={pacer.togglePause}
                      onRestart={pacer.restart}
                    />
                  )}
                </>
              }
              onDockChange={dock}
              onProgressBarToggle={() =>
                void saveSettings({ showTopProgressBar: !settings.showTopProgressBar })
              }
              onOpenRating={() => setPrompt('manual')}
              onRescan={rescanArticle}
              onOpenDashboard={() => void openDashboard()}
            />
          }
        />
        {assist.pacerEnabled && pacer.mode === 'review' && (
          <PacerReviewPrompt onResume={pacer.restart} suspended={pacerSuspended} />
        )}
        {prompt && (
          <ComprehensionPrompt
            automatic={prompt === 'automatic'}
            score={snapshot.comprehensionScore}
            baselineWpm={settings.baselineWpm}
            onRate={async (score) =>
              (await controller.submitRating(score))
                ? { effectiveWpm: controller.effectiveWpmAtRating }
                : null
            }
            onDismiss={closePrompt}
          />
        )}
        {(error || ruler.error) && (
          <p className="fr-hud-panel fr-hud-error" role="alert">
            {error || ruler.error}
          </p>
        )}
      </div>
    </div>
  );
}

export function ReadingHudRoot({ controller, controls }: ReadingHudRootProps): ReactElement | null {
  if (!controller) return null;
  const { sessionId } = controller.getSnapshot();
  return <ReadingHudSession key={sessionId} controller={controller} controls={controls} />;
}
