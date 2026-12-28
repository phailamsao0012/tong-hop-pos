// Database giả cho các bài kiểm trang Voucher: 2 cửa hàng, 2 loại quà mỗi loại 10 tờ. Mã, tên, số điện thoại đều giả.
import { maAo } from '../../lib/demo/voucher';
import type { NguoiXem } from '../../lib/voucher/so-lieu';
import { KHOA_NGAU_NHIEN, taoBangVoucher } from '../../lib/voucher/bang';
import { emptyDb } from './d1-sqlite';

export const P = 'sieu-vo-gao', Q = 'oxytetra', HAN = '2027-02-15';
/** 9h sáng 20/01/2027 giờ Việt Nam. */
export const NAY = Date.parse('2027-01-20T02:00:00Z');
const MA = maAo();
/** Mã giả: bộ 1 là tờ 1–10, bộ 2 là tờ 11–20. */
export const ma = (bo: 1 | 2, stt: number) => MA[(bo - 1) * 10 + stt - 1];
export const du = (bo: 1 | 2, stt: number) => `XX-Y${bo}-${ma(bo, stt)}`;
export const nguoi = (role: NguoiXem['role'] = 'owner', x: Partial<NguoiXem> = {}): NguoiXem => ({ role, views: ['voucher'], posIds: null, team: 'all', teamScope: undefined, displayName: 'Người thử', ...x } as NguoiXem);
type DonThu = { pos?: string; status?: number; ngay?: string; luc?: string; sdt?: string | null; ten?: string; tien?: number; giao?: string | null; nguoi?: string };

/** `ngauNhien` = bộ phát ngẫu nhiên (28/12/2026). Bài kiểm luật cũ để trống: kho ghi phát từng tờ. */
export async function voucherThu(tuKhoa: [string[], string[]] = [[], []], ngauNhien: number[] = []) {
  const f = emptyDb();
  await taoBangVoucher(f.db);
  f.raw.prepare('INSERT INTO app_settings (key,value,updated_at) VALUES (?,?,?)').run(KHOA_NGAU_NHIEN, JSON.stringify({ bo: ngauNhien }), '2026-12-28T00:00:00');
  for (const [i, id] of [P, Q].entries()) f.raw.prepare("INSERT INTO pos_shops (id,name,shop_id,status,enabled) VALUES (?,?,?,'connected',1)").run(id, id, String(i + 1));
  for (const id of [P, Q]) f.raw.prepare("INSERT INTO pos_users (id,pos_id,user_id,name,fetched_at) VALUES (?,?,'u1','Nhân viên A','2027-01-01')").run(`${id}:u1`, id);
  for (const b of [1, 2] as const) {
    f.raw.prepare('INSERT INTO voucher_bo (id,ten,dau,tu_khoa,han,tao_luc) VALUES (?,?,?,?,?,?)').run(b, `Quà ${b}`, `XX-Y${b}-`, JSON.stringify(tuKhoa[b - 1]), HAN, '2026-12-24T00:00:00');
    for (let i = 1; i <= 10; i++) f.raw.prepare('INSERT INTO voucher_ma (ma,bo,stt) VALUES (?,?,?)').run(ma(b, i), b, i);
  }
  /** Thêm một đơn, trả mã đơn "<pos>:<số>". `luc` là giờ UTC; `ngay` = 10h sáng giờ VN của ngày đó. */
  const don = (so: number | string, x: DonThu = {}) => {
    const pos = x.pos ?? P, id = `${pos}:${so}`, luc = x.luc ?? `${x.ngay ?? '2027-01-10'}T03:00:00`;
    f.raw.prepare('INSERT INTO raw_pos_orders (id,pos_id,shop_id,source_order_id,phone,created_at,updated_at,status_code,seller_id,current_total,net_total,customer_name,delivered_at,fetched_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id, pos, pos === P ? '1' : '2', String(so), x.sdt === undefined ? '0900000001' : x.sdt, luc, luc, x.status ?? 1, x.nguoi ?? 'u1', x.tien ?? 100, x.tien ?? 100, x.ten ?? 'Khách A', x.giao === undefined ? (x.status === 3 ? luc : null) : x.giao, luc);
    return id;
  };
  /** Ghi mã vào ghi chú của một đơn, như lượt kéo đơn đã đọc ra. */
  const ghi = (m: string, id: string, chu: string) => { f.raw.prepare('INSERT INTO voucher_don (ma,don,ghi_chu,thay_luc) VALUES (?,?,?,?)').run(m, id, chu, '2027-01-20T01:00:00'); };
  /** Phát ở trang. */
  const phat = (bo: 1 | 2, stt: number, id: string, luc = '2027-01-10T04:00:00', sdt = '0900000001') => { f.raw.prepare("UPDATE voucher_ma SET don_phat=?,phat_luc=?,phat_boi='Kho',sdt=? WHERE bo=? AND stt=?").run(id, luc, sdt, bo, stt); };
  const trangThai = (id: string, status: number) => { f.raw.prepare('UPDATE raw_pos_orders SET status_code=? WHERE id=?').run(status, id); };
  return { ...f, don, ghi, phat, trangThai };
}
