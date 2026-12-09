import { defineBackground } from '#imports';
import { registerBackgroundHandlers } from '@/messaging/handlers';

export default defineBackground(() => {
  registerBackgroundHandlers();
});
