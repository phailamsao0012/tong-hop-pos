// Chiều cao và chia trang ảnh tự chọn (gói báo cáo Zalo từng người, 09/12/2026). Thuần: tick (lib/zalo/zalo-tick.ts) chia trang trước khi
// lưu ảnh, trang ảnh (app/zalo-goi-image.tsx) dùng cùng số đo nên ImageResponse có chiều cao cố định đúng nội dung.
import type { GoiBlock, GoiReport } from '@/lib/zalo/goi/danh-muc';

export const GOI_IMAGE_WIDTH = 1080;
/** Ảnh dài hơn mức này thì tách thành nhiều ảnh (Zalo thu nhỏ ảnh quá dài, chữ khó đọc). */
export const GOI_MAX_HEIGHT = 2400;
export const GH = { head: 150, gap: 30, tiles: 214, tileGap: 16, secTitle: 48, th: 50, tr: 54, note: 60, footLine: 25, footPad: 44, footChars: 100 };

export const blockHeight = (b: GoiBlock) =>
  b.kind === 'tiles' ? GH.tiles + GH.tileGap : b.kind === 'note' ? GH.note : GH.secTitle + GH.th + Math.max(1, b.rows.length) * GH.tr + GH.gap;
export const footHeight = (foot: string[]) => (foot.length ? GH.footPad + foot.reduce((a, f) => a + Math.ceil(f.length / GH.footChars), 0) * GH.footLine : 20);
export const goiHeight = (r: GoiReport) => GH.head + GH.gap + r.blocks.reduce((a, b) => a + blockHeight(b), 0) + footHeight(r.foot) + 10;

/** Chia một ảnh dài thành các trang không quá GOI_MAX_HEIGHT (chân ảnh chỉ ở trang cuối). Bảng dài hơn một trang thì cắt hàng. */
export function goiPages(r: GoiReport): GoiReport[] {
  if (goiHeight(r) <= GOI_MAX_HEIGHT) return [{ ...r, title: pageTitle(r, r.blocks) }];
  const room = GOI_MAX_HEIGHT - GH.head - GH.gap - 30;
  const pages: GoiBlock[][] = [[]];
  let used = 0;
  const push = (b: GoiBlock) => {
    const h = blockHeight(b);
    if (used + h > room && pages[pages.length - 1].length) { pages.push([]); used = 0; }
    pages[pages.length - 1].push(b); used += h;
  };
  for (const b of r.blocks) {
    if (b.kind === 'table' && blockHeight(b) > room) {
      const per = Math.max(1, Math.floor((room - GH.secTitle - GH.th - GH.gap) / GH.tr));
      for (let i = 0; i < b.rows.length; i += per) push({ ...b, title: i ? `${b.title} (tiếp)` : b.title, rows: b.rows.slice(i, i + per) });
    } else push(b);
  }
  // Chân ảnh ở trang cuối; trang cuối không đủ chỗ thì vẫn giữ (chỉ dài hơn một chút).
  return pages.map((blocks, i) => ({ ...r, title: pageTitle(r, blocks), blocks, foot: i === pages.length - 1 ? r.foot : [], page: `${i + 1}/${pages.length}` }));
}
/** Trang ảnh "Báo cáo riêng" chỉ có khối Vận đơn → "Báo cáo bộ phận Vận đơn" (sếp 13/12/2026). */
export const VANDON_TITLE = 'MEGATECH · Báo cáo bộ phận Vận đơn';
function pageTitle(r: GoiReport, blocks: GoiBlock[]) {
  return r.title === 'MEGATECH · Báo cáo riêng' && blocks.length && blocks.every((b) => b.dept === 'vandon') ? VANDON_TITLE : r.title;
}
