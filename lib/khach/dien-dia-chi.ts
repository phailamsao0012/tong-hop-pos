// Điền địa chỉ cho khách cũ từ JSON đơn đã lưu, một lô mỗi lần gọi (scripts/pc/dien-dia-chi-khach.ts). Chạy lại bao nhiêu lần cũng
// ra cùng kết quả: đơn cũ hơn dòng đang có thì không đổi gì. Không gọi Pancake.
import { ghiDiaChi, docDiaChi, type DiaChiGoc } from '@/lib/khach/dia-chi';
import { rawJsonJoin } from '@/lib/pancake/raw-json';

const J = rawJsonJoin('o');
export type LoDien = { rowid: number; don: number; coDiaChi: number; ghi: number; tinhLa: string[]; het: boolean };
export async function dienMotLo(db: D1Database, tuRowid: number, lo = 1000): Promise<LoDien> {
  const rows = (await db.prepare(`SELECT o.rowid AS rid, o.id, o.pos_id, o.phone, o.created_at, CASE WHEN json_valid(${J.expr}) THEN json_extract(${J.expr},'$.shipping_address') END AS dc
    FROM raw_pos_orders o ${J.join} WHERE o.rowid>? ORDER BY o.rowid LIMIT ?`).bind(tuRowid, lo)
    .all<{ rid: number; id: string; pos_id: string; phone: string | null; created_at: string | null; dc: string | null }>()).results;
  const cau: D1PreparedStatement[] = [], la = new Set<string>();
  for (const r of rows) {
    let dc: DiaChiGoc | null = null;
    try { dc = r.dc ? JSON.parse(r.dc) as DiaChiGoc : null; } catch { /* không phải object */ }
    const a = docDiaChi(dc);
    if (a?.laTinh && a.tinh) la.add(a.tinh);
    cau.push(...ghiDiaChi(db, { id: r.id, posId: r.pos_id, phone: r.phone, luc: r.created_at, diaChi: dc }));
  }
  const kq = cau.length ? await db.batch(cau) : [];
  return { rowid: Number(rows.at(-1)?.rid ?? tuRowid), don: rows.length, coDiaChi: cau.length, ghi: kq.reduce((s, r) => s + (Number(r.meta?.changes ?? r.meta?.rows_written ?? 0) > 0 ? 1 : 0), 0), tinhLa: [...la], het: rows.length < lo };
}
