import { defineBackground } from '#imports';
import { registerBackgroundHandlers } from '@/messaging/handlers';
import { registerTrackingLifecycle } from '@/messaging/tracking-lifecycle';

export default defineBackground(() => {
  registerBackgroundHandlers();
  registerTrackingLifecycle();
});
