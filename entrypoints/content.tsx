import { createShadowRootUi, defineContentScript } from '#imports';
import { createRoot, type Root } from 'react-dom/client';
import type { SessionController } from '@/core/tracker/session-controller';
import { registerContentTracking } from '@/messaging/content-handlers';
import { createInPageControls } from '@/messaging/inpage-controls';
import { ReadingHudRoot } from '@/ui/hud/ReadingHudRoot';
import { createLogger } from '@/utils/logger';
import '@/ui/styles/shadow-ui.css';

const logger = createLogger('Content');

export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  runAt: 'document_idle',
  cssInjectionMode: 'ui',
  async main(ctx) {
    const controls = createInPageControls();
    let controller: SessionController | null = null;
    let root: Root | undefined;
    const renderHud = (): void => {
      if (ctx.isValid) root?.render(<ReadingHudRoot controller={controller} controls={controls} />);
    };
    registerContentTracking(ctx, {
      controls,
      onControllerChange(next) {
        controller = next;
        renderHud();
      },
    });
    try {
      const ui = await createShadowRootUi(ctx, {
        name: 'fr-reading-ui',
        position: 'overlay',
        anchor: 'html',
        onMount(container) {
          container.classList.add('fr-inpage-root');
          root = createRoot(container);
          renderHud();
          return root;
        },
        onRemove(mounted) {
          mounted?.unmount();
          root = undefined;
        },
      });
      if (ctx.isInvalid) return;
      ui.mount();
    } catch {
      logger.warn('Could not mount the isolated reading UI');
    }
  },
});
