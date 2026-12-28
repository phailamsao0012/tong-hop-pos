// Build máy chủ nhắn tin cho PC (plan 2026-12-12-nhan-tin-trong-app, C10): đóng gói chat/server.ts thành dist/chat/server.js,
// chạy bằng `node dist/chat/server.js`, tiến trình riêng với web tổng (đổi bản web không làm rớt chat).
import { builtinModules } from 'node:module';
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    ssr: true,
    outDir: 'dist/chat',
    emptyOutDir: true,
    target: 'node22',
    minify: false,
    rolldownOptions: {
      input: { server: 'chat/server.ts' },
      external: [...builtinModules, ...builtinModules.map((m) => `node:${m}`)],
      output: { format: 'es', entryFileNames: '[name].js', chunkFileNames: '[name]-[hash].js' },
    },
  },
});
