// Đếm cuộc gọi CSKH theo người × ngày VN, đọc ghi chú theo từng ngày và gộp ngay (luật ở lib/reports/calls-rules.ts).
// Dùng chung cho bảng Cuộc gọi (calls-report.ts, cả lượt làm nóng cache) và huy hiệu menu (cskh-badge.ts) để số khớp nhau.
//
// Cách đọc (30/11/2026, Đầu não duyệt cách A): giao diện D1 (và bản PC pc/d1-core.ts) chỉ trả cả mảng kết quả, không có
// đọc dần (iterate/stream). Nên đọc TỪNG NGÀY VN, mỗi ngày phân trang theo khoá (created_at, id) mỗi trang TRANG_GHI_CHU dòng,
// trên đúng chỉ mục idx_customer_notes_pos_created như câu đếm cũ. Hết một ngày thì chạy luật cho từng người, giữ lại số đã gộp,
// bỏ các dòng của ngày đó. Không bao giờ giữ mọi ghi chú của cả kỳ trong bộ nhớ:
//   bộ nhớ ≈ NGAY_SONG_SONG ngày × số ghi chú một ngày × (vài trường ngắn + tối đa 80 ký tự nội dung).
// Mỗi ngày là một khoảng chỉ mục riêng, không quét lại ngày khác; chỉ ngày quá một trang mới đọc lại phần cùng giây ở mép trang.
import { NOTE_LIVE } from '@/lib/pancake/note-removed';
import { addDays, vnRangeUtc } from '@/lib/shared/report-time';
import { hetCaPhut, khoaKhach, luatNgay, rutGonNoiDung, NOI_DUNG_DOC_KY_TU, type GhiChu, type TongNgay } from '@/lib/reports/calls-rules';

export const TRANG_GHI_CHU = 5000;
/** Số ngày đọc cùng lúc (kỳ dài như Năm nay / Từ đầu vẫn chạy được mà bộ nhớ có trần). */
export const NGAY_SONG_SONG = 4;

type Row = { id: string; pos_id: string; customer_id: string | null; phone: string | null; author_id: string | null; author_name: string | null; created_at: string; source: string; m: string | null };
/** Số của một người trong một ngày. notes / customers giữ đúng cách tính cũ (số ghi chú, số khách khác nhau). */
export type NgayNguoi = { authorId: string; authorName: string | null; day: string; notes: number; customers: number; tong: TongNgay };

/**
 * authorSql: điều kiện thêm trên n.author_id (teamFilter), nối sau WHERE, không có tham số.
 * Kết quả xếp theo ngày tăng dần rồi theo mã người viết, để thứ tự luôn giống nhau.
 */
export async function demCuocTheoNgay(db: D1Database, o: { posIds: string[]; start: string; end: string; authorSql?: string; now?: number }): Promise<NgayNguoi[]> {
  const days: string[] = [];
  for (let d = o.start; d <= o.end; d = addDays(d, 1)) days.push(d);
  return demCacNgay(db, o.posIds, days, o.authorSql ?? '', o.now ?? Date.now());
}

/** Như demCuocTheoNgay nhưng cho một danh sách ngày bất kỳ (tăng dần); sổ đêm (calls-daily.ts) dùng cho các ngày chưa có sổ. */
export async function demCacNgay(db: D1Database, posIds: string[], days: string[], authorSql: string, now: number): Promise<NgayNguoi[]> {
  if (!posIds.length) return [];
  const out: NgayNguoi[][] = Array.from({ length: days.length }, (): NgayNguoi[] => []);
  for (let i = 0; i < days.length; i += NGAY_SONG_SONG) {
    const group = days.slice(i, i + NGAY_SONG_SONG);
    const res = await Promise.all(group.map(async (d) => gomNgay(await docNgay(db, posIds, d, authorSql), d, now)));
    res.forEach((r, j) => { out[i + j] = r; });
  }
  return out.flat();
}

/** Một ghi chú đã rút gọn: đủ để đếm (người viết, khách, nội dung ngắn), không giữ cả nội dung. */
export type DongGhiChu = { authorId: string | null; authorName: string | null; posId: string; khach: string | null; note: GhiChu };

/** Đọc mọi ghi chú của một ngày VN (đã rút gọn), phân trang theo khoá (created_at, id). */
export async function docNgay(db: D1Database, posIds: string[], day: string, authorSql: string): Promise<DongGhiChu[]> {
  const { startUtc, endUtc } = vnRangeUtc(day, day);
  const ph = posIds.map(() => '?').join(',');
  const out: DongGhiChu[] = [];
  let after: { at: string; id: string } | null = null;
  for (;;) {
    const keyset: string = after ? ' AND n.created_at>=? AND (n.created_at>? OR n.id>?)' : '';
    const binds: string[] = [...posIds, startUtc, endUtc, ...(after ? [after.at, after.at, after.id] : [])];
    const page: Row[] = (await db.prepare(`SELECT n.id, n.pos_id, n.customer_id, n.phone, n.author_id, n.author_name, n.created_at, n.source, substr(n.message,1,${NOI_DUNG_DOC_KY_TU}) AS m
      FROM customer_notes n WHERE n.pos_id IN (${ph}) AND n.created_at>=? AND n.created_at<? AND ${NOTE_LIVE('n.')}${keyset}${authorSql} ORDER BY n.created_at, n.id LIMIT ${TRANG_GHI_CHU}`)
      .bind(...binds).all<Row>()).results;
    for (const r of page) {
      // Như COUNT(DISTINCT pos_id||':'||COALESCE(customer_id,phone)): thiếu cả hai thì không tính khách.
      const c = r.customer_id ?? r.phone;
      // Rút gọn nội dung ngay lúc đọc: chỉ giữ phần đủ nhận knm và so trùng.
      out.push({ authorId: r.author_id, authorName: r.author_name, posId: r.pos_id, khach: c === null ? null : `${r.pos_id}:${c}`,
        note: { id: r.id, at: r.created_at, khach: khoaKhach(r.pos_id, r.customer_id, r.phone), text: rutGonNoiDung(r.m) } });
    }
    if (page.length < TRANG_GHI_CHU) break;
    const last: Row = page[page.length - 1];
    after = { at: last.created_at, id: last.id };
  }
  return out;
}

/** Gộp ghi chú của MỘT ngày theo người viết và chạy luật cuộc. Thứ tự đầu vào không ảnh hưởng kết quả. */
export function gomNgay(rows: Iterable<DongGhiChu>, day: string, now: number): NgayNguoi[] {
  const byAuthor = new Map<string, { name: string | null; notes: GhiChu[]; customers: Set<string> }>();
  for (const r of rows) {
    const id = r.authorId ?? '';
    let a = byAuthor.get(id);
    if (!a) { a = { name: null, notes: [], customers: new Set() }; byAuthor.set(id, a); }
    // Như MAX(author_name) của câu cũ.
    if (r.authorName !== null && (a.name === null || r.authorName > a.name)) a.name = r.authorName;
    if (r.khach !== null) a.customers.add(r.khach);
    a.notes.push(r.note);
  }
  const hetCa = hetCaPhut(day, now);
  return [...byAuthor.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([authorId, a]) => ({
    authorId, authorName: a.name, day, notes: a.notes.length, customers: a.customers.size,
    tong: luatNgay(a.notes, { hetCa, coNguoiViet: authorId !== '' }).tong,
  }));
}
