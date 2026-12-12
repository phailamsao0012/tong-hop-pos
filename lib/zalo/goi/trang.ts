// Thẻ, chiều cao và chia trang ảnh tự chọn (gói báo cáo Zalo từng người, 09/12/2026). Thuần: tick (lib/zalo/zalo-tick.ts) chia trang trước khi
// lưu ảnh, trang ảnh (app/zalo-goi-image.tsx) vẽ cùng thẻ nên ImageResponse có chiều cao cố định đúng nội dung.
// Từ 12/12/2026 giống hẳn mẫu thẻ ZBS (anh Vũ): ô số và bảng thành các dòng nhãn – số (lib/zalo/the-do.ts).
import type { GoiBlock, GoiReport, GoiText } from '@/lib/zalo/goi/danh-muc';
import { theDocHeight, theTable, theWarnRow, type TheDoc, type TheSection, type TheTone } from '@/lib/zalo/the-do';

export const GOI_IMAGE_WIDTH = 1080;
/** Ảnh dài hơn mức này thì tách thành nhiều ảnh (Zalo thu nhỏ ảnh quá dài, chữ khó đọc). */
export const GOI_MAX_HEIGHT = 2400;

const toneOf = (t: GoiText): TheTone | undefined => (t.red || t.tone === 'bad' ? 'dn' : t.tone === 'good' ? 'up' : t.tone === 'muted' ? 'mut' : undefined);
const LINK: Record<string, string> = { Sale: 'Sale', CSKH: 'CSKH', Marketing: 'Marketing', 'Vận đơn': 'Vận đơn' };

function section(b: GoiBlock): TheSection {
  if (b.kind === 'tiles') {
    return { rows: b.tiles.map((t) => ({ label: `${t.label[0]}${t.label.slice(1).toLowerCase()}`, value: [{ t: t.value, tone: t.red ? 'dn' : 'a' }], subs: t.lines.map((l) => [{ t: l.t, tone: toneOf(l) }]) })) };
  }
  if (b.kind === 'note') return b.head ? { head: b.text, rows: [] } : { rows: [theWarnRow(b.text, !!b.bad)] };
  return theTable(b.title, b.head, b.rows.map((r) => r.map((c) => ({ t: c.t, tone: toneOf(c) }))));
}

export function goiDoc(r: GoiReport): TheDoc {
  const name = r.title.replace(/^MEGATECH · /, '');
  return {
    pill: r.page,
    title: name.startsWith('Báo cáo') ? name : `Báo cáo ${name}`,
    greet: [{ t: 'Kính gửi ' }, { t: 'anh/chị', b: true }, { t: `, ${r.sub}.` }],
    sections: r.blocks.map(section),
    b1: `Xem chi tiết: posmegatech.com › ${LINK[name] ?? 'Tổng quan'}`,
    b2: r.page ? `Ảnh ${r.page}` : 'Báo cáo theo mục anh/chị đã chọn',
    notes: r.foot,
  };
}
export const goiHeight = (r: GoiReport) => theDocHeight(goiDoc(r), GOI_IMAGE_WIDTH);

/** Chia một ảnh dài thành các trang không quá GOI_MAX_HEIGHT (chân ảnh chỉ ở trang cuối). Bảng dài hơn một trang thì cắt hàng. */
export function goiPages(r: GoiReport): GoiReport[] {
  if (goiHeight(r) <= GOI_MAX_HEIGHT) return [r];
  const empty = { ...r, blocks: [], foot: [], page: '9/9' };
  const base = goiHeight(empty);
  const h = (blocks: GoiBlock[]) => goiHeight({ ...empty, blocks }) - base;
  const room = GOI_MAX_HEIGHT - base - 30;
  const pages: GoiBlock[][] = [[]];
  const push = (b: GoiBlock) => {
    const cur = pages[pages.length - 1];
    if (cur.length && h([...cur, b]) > room) pages.push([b]);
    else cur.push(b);
  };
  for (const b of r.blocks) {
    if (b.kind === 'table' && h([b]) > room) {
      let start = 0;
      while (start < b.rows.length) {
        let end = start + 1;
        const part = (e: number): GoiBlock => ({ ...b, title: start ? `${b.title} (tiếp)` : b.title, rows: b.rows.slice(start, e) });
        while (end < b.rows.length && h([part(end + 1)]) <= room) end++;
        push(part(end));
        start = end;
      }
    } else push(b);
  }
  // Chân ảnh ở trang cuối; trang cuối không đủ chỗ thì vẫn giữ (chỉ dài hơn một chút).
  return pages.map((blocks, i) => ({ ...r, blocks, foot: i === pages.length - 1 ? r.foot : [], page: `${i + 1}/${pages.length}` }));
}
