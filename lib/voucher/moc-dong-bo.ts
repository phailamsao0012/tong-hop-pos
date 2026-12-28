// Đọc mã voucher trong ghi chú của các đơn vừa kéo từ Pancake về (gọi ở lib/pancake/sync.ts sau khi đơn đã ghi xong).
// Không gọi thêm Pancake, không đổi câu ghi đơn. Lỗi ở đây chỉ ghi một dòng log, không bao giờ làm hỏng lượt kéo đơn.
import type { SourceOrder } from '@/lib/pancake/pancake';
import { khoMa } from '@/lib/voucher/bang';
import { docMa, ghiKieu, maGan, type KhoMa } from '@/lib/voucher/nhan-ma';
import { PHUT_LUI } from '@/lib/voucher/dinh';
import { capNhatLichSu, cauSu, damBao, mocGio } from '@/lib/voucher/lich-su';
import { DA_GUI, DON_CHET, ms, soSdt } from '@/lib/voucher/trang-thai';
import { phoneVariants } from '@/lib/shared/search-query';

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
  const kho = await khoMa(db).catch((error: unknown) => { console.error(`voucher ${posId}: không đọc được danh sách mã`, error); return null; });
  if (!kho) return 0;
  const ghi = await docGhiChu(db, kho, posId, orders, now);
  await sauKeoDon(db, posId, orders, ghi, ms(now));
  return ghi;
}

const TINH_LAI_MS = 30 * 60000, lanCuoi = new WeakMap<D1Database, number>();
/** Sau khi đọc ghi chú: gắn đơn cho các tờ đang chờ, rồi ghi lịch sử những gì vừa đổi. Chỉ tính lại khi lượt này có đơn dính tới voucher, hoặc mỗi 30 phút. */
async function sauKeoDon(db: D1Database, posId: string, orders: readonly SourceOrder[], daGhi: number, now: number): Promise<void> {
  try {
    if (!orders.length && now - (lanCuoi.get(db) ?? 0) < TINH_LAI_MS) return;
    await damBao(db, now);
    const gan = orders.length ? await ganDonCho(db, posId, now) : 0;
    const dinhToi = daGhi || gan || now - (lanCuoi.get(db) ?? 0) >= TINH_LAI_MS || !!(await db.prepare('SELECT 1 AS co FROM json_each(?) j WHERE j.value IN (SELECT don FROM voucher_don UNION SELECT don FROM voucher_dinh WHERE don IS NOT NULL) LIMIT 1')
      .bind(JSON.stringify(orders.map((o) => `${posId}:${o.id}`))).first());
    if (!dinhToi) return;
    lanCuoi.set(db, now);
    await capNhatLichSu(db, now);
  } catch (error) { console.error(`voucher ${posId}: không gắn được đơn cho tờ đang chờ`, error); }
}

/**
 * Tờ đã đính cho khách mà chưa có đơn: gắn vào đơn đầu tiên của đúng số điện thoại đó, cùng cửa hàng, lên sau lúc đính (lùi PHUT_LUI phút). Đọc đơn đã có
 * trong web theo chỉ mục số điện thoại, không gọi Pancake. Đơn người đính đã thấy mà không chọn thì bỏ qua. Trả số tờ vừa gắn.
 */
export async function ganDonCho(db: D1Database, posId: string, now: number): Promise<number> {
  const cho = (await db.prepare('SELECT ma,sdt,luc,bo_qua FROM voucher_dinh WHERE pos=? AND don IS NULL').bind(posId).all<{ ma: string; sdt: string; luc: string; bo_qua: string }>()).results;
  if (!cho.length) return 0;
  const tu = (luc: string) => new Date(ms(luc) - PHUT_LUI * 60000).toISOString().slice(0, 19);
  const so = [...new Set(cho.flatMap((c) => [c.sdt, ...phoneVariants(c.sdt)]))];
  const don = (await db.prepare(`SELECT o.id,o.phone,o.created_at FROM json_each(?) s CROSS JOIN raw_pos_orders o ON o.pos_id=? AND o.phone=s.value WHERE o.created_at>=? AND COALESCE(o.status_code,0) NOT IN (${DON_CHET.join(',')}) ORDER BY o.created_at,o.id`)
    .bind(JSON.stringify(so), posId, cho.map((c) => tu(c.luc)).sort()[0]).all<{ id: string; phone: string; created_at: string }>()).results;
  const luc = mocGio(now), cau: D1PreparedStatement[] = [];
  let gan = 0;
  for (const c of cho) {
    const boQua = c.bo_qua, d = don.find((x) => soSdt(x.phone) === c.sdt && x.created_at >= tu(c.luc) && !boQua.includes(JSON.stringify(x.id)));
    if (!d) continue;
    gan++;
    cau.push(db.prepare("UPDATE voucher_dinh SET don=?,tu='tu_dong',gan_luc=? WHERE ma=? AND luc=? AND don IS NULL").bind(d.id, luc, c.ma, c.luc),
      cauSu(db, { ma: c.ma, viec: 'gan_don', boi: 'Web', don: d.id, sdt: c.sdt, chu: 'Đơn về web, tự gắn' }, now, ['EXISTS (SELECT 1 FROM voucher_dinh WHERE ma=? AND don=? AND gan_luc=?)', c.ma, d.id, luc]));
  }
  for (let i = 0; i < cau.length; i += 100) await db.batch(cau.slice(i, i + 100));
  return gan;
}

async function docGhiChu(db: D1Database, kho: KhoMa, posId: string, orders: readonly SourceOrder[], now: string): Promise<number> {
  try {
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
