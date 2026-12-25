import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'fix-same-origin-credentials',
      transformIndexHtml(html) {
        // Ensure same-origin module scripts & styles send cookies (required for EdgeOne China preview tokens on iOS Safari / WeChat)
        return html
          .replace(/<script type="module" crossorigin /g, '<script type="module" crossorigin="use-credentials" ')
          .replace(/<link rel="modulepreload" crossorigin /g, '<link rel="modulepreload" crossorigin="use-credentials" ')
          .replace(/<link rel="stylesheet" crossorigin /g, '<link rel="stylesheet" ');
      }
    }
  ],
  server: {
    host: true,
    port: 5173
  },
  build: {
    target: 'es2020',
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three']
        }
      }
    }
  }
});
