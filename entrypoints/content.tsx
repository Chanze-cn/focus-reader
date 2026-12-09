import { createShadowRootUi, defineContentScript } from '#imports';
import { registerContentTracking } from '@/messaging/content-handlers';
import { createLogger } from '@/utils/logger';
import '@/ui/styles/shadow-ui.css';

const logger = createLogger('Content');

export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  runAt: 'document_idle',
  cssInjectionMode: 'ui',
  async main(ctx) {
    registerContentTracking(ctx);
    try {
      const ui = await createShadowRootUi(ctx, {
        name: 'fr-reading-ui',
        position: 'overlay',
        anchor: 'body',
        onMount(container) {
          container.classList.add('fr-inpage-root');
          container.hidden = true;
        },
      });
      if (ctx.isInvalid) return;
      const syncFullscreen = (): void => {
        ui.shadowHost.hidden = document.fullscreenElement !== null;
      };
      ctx.addEventListener(document, 'fullscreenchange', syncFullscreen, { passive: true });
      syncFullscreen();
      ui.mount();
    } catch {
      logger.warn('Could not mount the isolated reading UI');
    }
  },
});
