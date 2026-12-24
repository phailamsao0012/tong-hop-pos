// Pancake giả cho bài kiểm ghi chú bị xoá (tests/ghi-chu-da-xoa*.test.ts): một POS, khách và ghi chú ảo.
import { emptyDb } from './d1-sqlite';
import { customerStatements, forgetOtherSeen, type NotesByStaffState } from '../../lib/pancake/customers-sync';
import { setPancakeTransport, type SourceCustomer, type SourceNote } from '../../lib/pancake/pancake';
import { demCuocTheoNgay } from '../../lib/reports/calls-count';

export const POS_ID = 'oxytetra', now = new Date('2026-12-24T03:00:00Z'); // 10h00 giờ VN
export const shop = { id: POS_ID, shop_id: '1' };
export const giay = (gio: string) => Date.parse(`2026-12-${gio}:00Z`) / 1000;
export const note = (id: string, gio: string, them: Partial<SourceNote> = {}): SourceNote => ({ id, message: `Ghi chú ảo ${id}`, created_at: giay(gio), created_by: { id: 'cs1', name: 'NV ảo' }, ...them });
export const xoa = (n: SourceNote, gio = '24T02:45'): SourceNote => ({ ...n, removed_at: giay(gio) });
export const cust = (id: string, notes: SourceNote[], giu: string | null = 'cs1'): SourceCustomer => ({ id, customer_id: `${id}-src`, name: 'Khách ảo', assigned_user_id: giu, updated_at: '2026-12-24T02:50:00', phone_numbers: ['0900000000'], notes });
export const so = (): NotesByStaffState => ({ at: {}, hot: {}, hour: {}, slowUntil: {}, pages: {}, next: {}, holders: {}, saved: '' });
export const sau = (phut: number, goc = now) => new Date(goc.getTime() + phut * 60000);
/** Pancake trả: khách theo người phụ trách đang hỏi (hoặc mọi khách), và ghi chú đầy đủ của một khách. */
export function pancake(khach: () => SourceCustomer[], day?: (id: string) => SourceNote[]) {
  const goi: string[] = [];
  setPancakeTransport(async (url) => {
    const q = url.searchParams, uid = q.get('assigned_user_id'), ten = url.pathname.split('/').at(-1)!;
    goi.push(ten);
    if (ten === 'load_customer_notes') { const id = decodeURIComponent(url.pathname.split('/').at(-2)!); return Response.json({ customer_notes: [{ notes: day?.(id) ?? khach().find((c) => c.customer_id === id)?.notes ?? [] }] }); }
    const ids = q.get('customer_ids')?.split(','), l = khach().filter((c) => (!uid || c.assigned_user_id === uid) && (!ids || ids.includes(String(c.customer_id)))), co = Number(q.get('page_size') ?? 30), trang = Number(q.get('page_number') ?? 1);
    return Response.json({ success: true, data: l.slice((trang - 1) * co, trang * co), total_entries: l.length });
  });
  return goi;
}
export function fixture(t: { after: (fn: () => void) => void }) {
  const f = emptyDb();
  forgetOtherSeen();
  t.after(() => { f.raw.close(); setPancakeTransport(async () => { throw new Error('Transport closed'); }); });
  f.raw.prepare("INSERT INTO pos_shops (id,name,status,enabled) VALUES (?,?,'connected',1) ON CONFLICT DO NOTHING").run(POS_ID, 'POS ảo');
  /** [số ghi chú, số cuộc] của một ngày. */
  const dem = async (day = '2026-12-24') => { const r = await demCuocTheoNgay(f.db, { posIds: [POS_ID], start: day, end: day, now: now.getTime() }); return r.reduce((s, x) => [s[0] + x.notes, s[1] + x.tong.cuoc], [0, 0]); };
  const con = () => (f.raw.prepare('SELECT id, removed_at IS NOT NULL AS xoa FROM customer_notes ORDER BY id').all() as { id: string; xoa: number }[]).map((r) => `${r.id}${r.xoa ? ' xoá' : ''}`);
  /** Ghi chú đang đứng tên khách nào. */
  const cua = (id: string) => (f.raw.prepare('SELECT customer_id AS c FROM customer_notes WHERE id=?').get(id) as { c: string | null } | undefined)?.c;
  const dong = (id: string) => { const r = f.raw.prepare('SELECT last_note_at AS luc, note_count AS so FROM pos_customers WHERE customer_id=?').get(id) as { luc: string | null; so: number }; return [r.luc, r.so]; };
  const luu = async (l: SourceCustomer[]) => { for (const c of l) await f.db.batch(customerStatements(f.db, POS_ID, c, '2026-12-23T03:00:00.000Z')); };
  return { ...f, dem, con, cua, dong, luu };
}
