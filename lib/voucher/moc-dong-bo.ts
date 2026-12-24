// Đọc mã voucher trong ghi chú của các đơn vừa kéo từ Pancake về (gọi ở lib/pancake/sync.ts sau khi đơn đã ghi xong).
// Không gọi thêm Pancake, không đổi câu ghi đơn. Lỗi ở đây chỉ ghi một dòng log, không bao giờ làm hỏng lượt kéo đơn.
import type { SourceOrder } from '@/lib/pancake/pancake';
import { khoMa } from '@/lib/voucher/bang';
import { docMa, ghiKieu, maGan } from '@/lib/voucher/nhan-ma';
import { DA_GUI } from '@/lib/voucher/trang-thai';

/** Giữ đủ dài để chữ "đổi", "kèm" đứng cạnh mã không bị cắt mất. */
const DAI_GHI_CHU = 2000;
/** Cắt ghi chú mà không cắt đôi một biểu tượng: nửa biểu tượng cất vào database đọc ra khác đi, lượt nào cũng tưởng ghi chú vừa đổi. */
const catGhiChu = (s: string) => s.replace(/[\uD800-\uDFFF]/gu, '').slice(0, DAI_GHI_CHU).replace(/[\uD800-\uDBFF]$/, '');
/** Gói hàng đã rời kho, kể cả đang hoàn hay đã hoàn: đơn đang hoàn có khi lại giao được. */
const DA_ROI_KHO = [...DA_GUI, 4, 5];
/** Hai ô ghi chú của đơn (nội bộ và để in). null = nguồn không trả ô nào: không kết luận gì về đơn này. */
export function chuGhiChu(o: Pick<SourceOrder, 'note' | 'note_print'>): string | null {
  if (o.note === undefined && o.note_print === undefined) return null;
  return [o.note, o.note_print].filter((s): s is string => typeof s === 'string' && !!s.trim()).map((s) => s.trim()).join('\n');
}

/**
 * Cập nhật bảng voucher_don theo ghi chú hiện tại của các đơn. Trả số dòng đã ghi (0 khi không có gì đổi).
 * Mã bị xoá khỏi ghi chú: đơn chưa gửi thì bỏ dòng; đơn đã rời kho thì GIỮ, vì quà hoặc voucher đã đi theo gói, không được mở lại mã
 * (gõ nhầm thì bấm "Giữ đơn sau" ở Cần xem). Chữ ghi sai mã cũng vậy: anh có khi đã bấm "Là tờ này" cho chữ đó, chỉ bỏ khi ghi chú đã sửa
 * thành mã đúng gần giống nó.
 *
 * Câu đã bấm ở Cần xem là trả lời cho ghi chú lúc đó. Ghi chú đổi nghĩa ("KÈM" thành "ĐỔI", "chưa đổi" thành "ĐỔI") hoặc hết mã thì các câu của
 * đúng cặp mã + đơn đó bỏ đi, việc nào còn thì hỏi lại. Không thì câu "không phải đổi quà" cũ che luôn lần đổi quà thật. Đơn chưa gửi mà ghi chú
 * viết thêm chữ thì chỉ bỏ câu "không phải đổi quà": quà có khi vừa được thêm vào gói. Gói đã đi thì viết thêm không đổi được trong gói có gì.
 */
export async function docVoucherTrongDon(db: D1Database, posId: string, orders: readonly SourceOrder[], now: string): Promise<number> {
  try {
    const kho = await khoMa(db);
    if (!kho) return 0;
    const don = new Map<string, { ghi: string; ma: Set<string>; roiKho: boolean }>();
    for (const o of orders) {
      const ghi = o.id === undefined || o.id === null ? null : chuGhiChu(o);
      if (ghi === null) continue;
      don.set(`${posId}:${o.id}`, { ghi, ma: new Set(docMa(ghi, kho).map((x) => x.ma)), roiKho: DA_ROI_KHO.includes(o.status ?? 0) });
    }
    if (!don.size) return 0;
    const cu = new Map<string, Map<string, string>>();
    for (const r of (await db.prepare('SELECT v.don,v.ma,v.ghi_chu FROM json_each(?) j CROSS JOIN voucher_don v ON v.don=j.value').bind(JSON.stringify([...don.keys()])).all<{ don: string; ma: string; ghi_chu: string }>()).results)
      cu.set(r.don, (cu.get(r.don) ?? new Map<string, string>()).set(r.ma, r.ghi_chu));
    const cau: D1PreparedStatement[] = [];
    for (const [id, d] of don) {
      const truoc = cu.get(id), ghi = catGhiChu(d.ghi);
      // Chữ ghi sai đã được chỉ đúng tờ ("la:<mã>") thì câu đã bấm nằm ở mã của tờ đó.
      const boCau = (ma: string, loai: string) => cau.push(db.prepare(`DELETE FROM voucher_quyet WHERE don=? AND ${loai} AND ma IN (SELECT ? UNION SELECT substr(chon,4) FROM voucher_quyet WHERE ma=? AND don=? AND loai='doc_sai' AND chon LIKE 'la:%')`).bind(id, ma, ma, id));
      for (const ma of d.ma) {
        const cu = truoc?.get(ma);
        if (cu === ghi) continue;
        cau.push(db.prepare('INSERT INTO voucher_don (ma,don,ghi_chu,thay_luc) VALUES (?,?,?,?) ON CONFLICT(ma,don) DO UPDATE SET ghi_chu=excluded.ghi_chu').bind(ma, id, ghi, now));
        if (cu === undefined) continue;
        if (ghiKieu(cu, ma, kho) !== ghiKieu(ghi, ma, kho)) boCau(ma, "loai NOT IN ('goi','doc_sai')"); else if (!d.roiKho) boCau(ma, "loai='khong_ro' AND chon='phat'");
      }
      const dung = new Set([...d.ma].filter((m) => kho.ma.has(m)));
      for (const ma of truoc?.keys() ?? []) if (!d.ma.has(ma) && !(d.roiKho && (kho.ma.has(ma) || !maGan(ma, { ma: dung }).length))) { cau.push(db.prepare('DELETE FROM voucher_don WHERE ma=? AND don=?').bind(ma, id)); boCau(ma, "loai<>'goi'"); }
    }
    let ghi = 0;
    for (let i = 0; i < cau.length; i += 100) for (const r of await db.batch(cau.slice(i, i + 100))) ghi += Number(r.meta?.rows_written ?? 0);
    return ghi;
  } catch (error) {
    console.error(`voucher ${posId}: bỏ qua lượt đọc mã`, error);
    return 0;
  }
}
