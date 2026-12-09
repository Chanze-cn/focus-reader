import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  manifestVersion: 3,
  modules: ['@wxt-dev/module-react'],
  srcDir: 'src',
  entrypointsDir: '../entrypoints',
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'FocusReader 清读 - 阅读注意力与提速训练',
    short_name: '清读',
    permissions: ['storage', 'activeTab', 'tabs'],
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      128: 'icon/128.png',
    },
  },
});
