// Vẽ mọi ảnh mẫu (số ảo) ra PNG để so trước/sau: tsx tests/support/anh-zalo-ve.tsx <thư mục>. Không chạy trong test.
import React from 'react';
import { mkdirSync, writeFileSync } from 'node:fs';
// Gói nằm sâu trong pnpm (web dùng next/og qua vinext); chỉ script chụp ảnh dùng.
import { ImageResponse } from '../../node_modules/.pnpm/@vercel+og@0.8.6/node_modules/@vercel/og/dist/index.node.js';
import { loadZaloFonts } from '../../app/zalo-fonts';
import { BOSS_IMAGE_WIDTH, BossImageView, bossImageHeight } from '../../app/zalo-boss-image';
import { MORNING_IMAGE_WIDTH, MorningImage, morningImageHeight } from '../../app/zalo-morning-image';
import { BossSlotImage, SLOT_IMAGE_WIDTH, bossSlotImageHeight } from '../../app/zalo-slot-image';
import { GoiImageView } from '../../app/zalo-goi-image';
import { GOI_IMAGE_WIDTH, goiHeight } from '../../lib/zalo/goi/trang';
import { bossImagesMau, bossNhieu, goiMau, morningMau, slotMau } from './anh-zalo-mau';
import type { BossImage, BossPage } from '../../lib/zalo/boss-report';

const out = process.argv[2] ?? 'anh';
mkdirSync(out, { recursive: true });
const fonts = await loadZaloFonts();
const save = async (name: string, el: React.ReactElement, width: number, height: number) => {
  const res = new ImageResponse(el, { width, height, fonts });
  writeFileSync(`${out}/${name}.png`, Buffer.from(await res.arrayBuffer()));
};
for (const { name, img } of bossImagesMau()) await save(name, <BossImageView img={img} />, BOSS_IMAGE_WIDTH, bossImageHeight(img));
for (const page of ['tong', 'sale', 'cskh', 'mkt'] as BossPage[]) { const img = { page, data: bossNhieu() } as BossImage; await save(`nhieu-${page}`, <BossImageView img={img} />, BOSS_IMAGE_WIDTH, bossImageHeight(img)); }
for (const { name, r } of morningMau()) await save(name, <MorningImage r={r} />, MORNING_IMAGE_WIDTH, morningImageHeight(r));
for (const { name, r } of slotMau()) await save(name, <BossSlotImage r={r} />, SLOT_IMAGE_WIDTH, bossSlotImageHeight(r));
for (const { name, r } of goiMau()) await save(name, <GoiImageView r={r} />, GOI_IMAGE_WIDTH, goiHeight(r));
