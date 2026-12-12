// Ghi túi từ của mọi ảnh mẫu ra JSON (chạy một lần trên bản cũ để làm mốc so: tests/fixtures/anh-zalo-chu-cu.json).
import React from 'react';
import { writeFileSync } from 'node:fs';
import { BossImageView, bossImageHeight } from '../../app/zalo-boss-image';
import { MorningImage, morningImageHeight } from '../../app/zalo-morning-image';
import { BossSlotImage, bossSlotImageHeight } from '../../app/zalo-slot-image';
import { GoiImageView } from '../../app/zalo-goi-image';
import { goiHeight } from '../../lib/zalo/goi/trang';
import { anhTu, bossImagesMau, goiMau, morningMau, slotMau } from './anh-zalo-mau';

export const tuMoiAnh = (): Record<string, string[]> => Object.fromEntries([
  ...bossImagesMau().map(({ name, img }) => [name, anhTu(<BossImageView img={img} />)]),
  ...morningMau().map(({ name, r }) => [name, anhTu(<MorningImage r={r} />)]),
  ...slotMau().map(({ name, r }) => [name, anhTu(<BossSlotImage r={r} />)]),
  ...goiMau().map(({ name, r }) => [name, anhTu(<GoiImageView r={r} />)]),
]);
/** Chiều cao từng ảnh mẫu (để so ảnh mới chỉ cao thêm đúng phần khung thẻ, bảng và dòng giữ nguyên). */
export const caoMoiAnh = (): Record<string, number> => Object.fromEntries([
  ...bossImagesMau().map(({ name, img }) => [name, bossImageHeight(img)]),
  ...morningMau().map(({ name, r }) => [name, morningImageHeight(r)]),
  ...slotMau().map(({ name, r }) => [name, bossSlotImageHeight(r)]),
  ...goiMau().map(({ name, r }) => [name, goiHeight(r)]),
]);
if (process.argv[2]) writeFileSync(process.argv[2], `${JSON.stringify({ cao: caoMoiAnh(), tu: tuMoiAnh() }, null, 1)}\n`);
