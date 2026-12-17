import { cloudflareTest } from '@cloudflare/vitest-pool-workers';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: {
          CHE_DO_THU: '1',
          DAO_TAO_KEY: 'khoa-thu-chi-dung-de-kiem-thu-0000000000',
          SHEET_KEY: 'khoa-sheet-thu-0000000000',
          SESSION_SECRET: 'khoa-phien-thu-0000000000',
          QUAN_LY_MA_NV: 'TNV005',
        },
      },
    }),
  ],
});
