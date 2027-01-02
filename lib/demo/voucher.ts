// Voucher giấy ẢO cho bản demo (24/12/2026): 300 mã giả gắn vào đơn ảo có sẵn, đủ mọi tình huống ở trang Voucher (chưa dùng, đã dùng, đã đính,
// chờ đơn, một mã hai đơn, quên thêm quà, đơn đổi bị huỷ, mã ghi sai...). Sinh tất định, không người thật, không mã thật.
import { addDays, todayVn } from '@/lib/shared/report-time';
import { quenKho, taoBangVoucher } from '@/lib/voucher/bang';
import { BANG_DIEN_TU, coForm, taoBangDt } from '@/lib/voucher/dien-tu';
import type { MucGiam } from '@/lib/voucher/muc-giam';
import { capNhatLichSu, cauSu, damBao, mocGio, quenBang } from '@/lib/voucher/lich-su';
import { chuaGui, soSdt, type Don } from '@/lib/voucher/trang-thai';

const CHU = 'ACDEFHJKMNPRTUVWXY3479', SO_TO = 100;
export const BO_AO = [
  { id: 1, ten: 'Quà tặng A 1 kg', dau: 'VC-QA-', tuKhoa: ['quà tặng a'], doi: 19 },
  { id: 2, ten: 'Quà tặng B 500 g', dau: 'VC-QB-', tuKhoa: ['quà tặng b'], doi: 11 },
  { id: 3, ten: 'Quà tặng C 1 lít', dau: 'VC-QC-', tuKhoa: ['quà tặng c'], doi: 7 },
] as const;

/** Mã giả, mã nào cũng có cả chữ lẫn số: 300 mã giấy đầu tiên, rồi tới mã điện tử. */
export function maAo(can = BO_AO.length * SO_TO): string[] {
  let hat = 20261224;
  const ra = new Set<string>();
  while (ra.size < can) {
    let s = '';
    for (let i = 0; i < 6; i++) { hat = (hat * 1103515245 + 12345) % 2147483648; s += CHU[Math.floor((hat / 2147483648) * CHU.length)]; }
    if (/\d/.test(s) && /[A-Z]/.test(s)) ra.add(s);
  }
  return [...ra];
}

type D = Pick<Don, 'id' | 'status'> & { pos: string; sdt: string; ten: string; tao: string };
/** Nạp voucher ảo khi chưa có hoặc đơn ảo đã làm mới. false = đơn ảo chưa kéo về đủ, lần sau thử lại. */
export async function seedVoucher(db: D1Database, now = Date.now()): Promise<boolean> {
  await taoBangVoucher(db);
  const con = await db.prepare('SELECT (SELECT COUNT(*) FROM voucher_ma) AS ma, (SELECT COUNT(*) FROM voucher_don v JOIN raw_pos_orders o ON o.id=v.don) AS don').first<{ ma: number; don: number }>();
  if (Number(con?.ma) && Number(con?.don) && (await coForm(db)).size) return true;
  const nay = todayVn(now), moc = (d: number) => `${addDays(nay, -d)}T00:00:00`, gio = (phut: number) => new Date(now - phut * 60000).toISOString().slice(0, 23);
  const ds = (await db.prepare("SELECT id,pos_id AS pos,phone AS sdt,COALESCE(customer_name,'') AS ten,created_at AS tao,status_code AS status FROM raw_pos_orders WHERE created_at>=? AND phone IS NOT NULL AND phone<>'' ORDER BY created_at,id").bind(moc(42)).all<D>()).results;
  // Phát ngẫu nhiên (28/12/2026): không tờ nào ghi phát. Mỗi khách một đơn đổi quà, chọn trong 25 ngày gần đây.
  const daCo = new Set<string>(), mot = ds.filter((d) => { const s = soSdt(d.sdt); if (d.tao < moc(25) || ![1, 2, 3, 16].includes(d.status) || daCo.has(s)) return false; daCo.add(s); return true; });
  const cho = ds.filter((d) => chuaGui(d as unknown as Don) && d.tao >= moc(4)), huy = ds.filter((d) => d.status === 6 && d.tao >= moc(8)), tongDoi = BO_AO.reduce((s, b) => s + b.doi, 0);
  if (mot.length < tongDoi + 12 || cho.length < 16 || huy.length < 1) return false;

  const ma = maAo(), luc = gio(0).slice(0, 19), lay = <T>(a: T[], i: number, n: number) => a[Math.floor((i * a.length) / n)];
  for (const t of ['voucher_dinh', 'voucher_su', 'voucher_nho']) await db.prepare(`DROP TABLE IF EXISTS ${t}`).run();
  quenBang(db);
  const cau: D1PreparedStatement[] = ['voucher_quyet', 'voucher_don', 'voucher_ma', 'voucher_bo'].map((t) => db.prepare(`DELETE FROM ${t}`));
  for (const b of BO_AO) cau.push(db.prepare('INSERT INTO voucher_bo (id,ten,dau,tu_khoa,han,tao_luc) VALUES (?,?,?,?,?,?)').bind(b.id, b.ten, b.dau, JSON.stringify(b.tuKhoa), addDays(nay, 32), luc));
  const ghi: { ma: string; don: string; chu: string }[] = [], maCua = (b: number, i: number) => ma[(b - 1) * SO_TO + i], dau = (b: number) => BO_AO[b - 1].dau, dung = (b: number, i: number) => `${dau(b)}${maCua(b, i)}`;
  let n = 0;
  for (const b of BO_AO) for (let i = 0; i < b.doi; i++) ghi.push({ ma: maCua(b.id, i), don: lay(mot, n++, tongDoi).id, chu: `${i % 3 ? 'ĐỔI ' : ''}${dung(b.id, i)}, tặng ${b.ten}` });
  // Các tình huống "Cần xem", mỗi loại một tờ.
  const khac = (d: D) => cho.find((x) => soSdt(x.sdt) !== soSdt(d.sdt) && x.id !== d.id && !ghi.some((g) => g.don === x.id)) ?? d;
  const dauTien = mot.find((d) => d.id === ghi[0].don)!;
  ghi.push({ ma: maCua(1, 0), don: khac(dauTien).id, chu: `đổi ${dung(1, 0)}, tặng ${BO_AO[0].ten}` }); // một mã hai đơn
  ghi.push({ ma: maCua(3, 80), don: khac(dauTien).id, chu: `đổi ${dung(3, 80)}` }); // đơn chưa gửi mà chưa ghi quà
  ghi.push({ ma: maCua(2, 41), don: huy[0].id, chu: `đổi ${dung(2, 41)}, tặng ${BO_AO[1].ten}` }); // đơn đổi quà bị huỷ
  const sai = `${maCua(1, 45).slice(0, 5)}${maCua(1, 45)[5] === 'A' ? 'C' : 'A'}`;
  if (!ma.includes(sai)) ghi.push({ ma: sai, don: khac(dauTien).id, chu: `đổi ${dau(1)}${sai}, tặng ${BO_AO[0].ten}` }); // đọc sai một ký tự

  BO_AO.forEach((b) => { for (let i = 0; i < SO_TO; i++) {
    const bo = b.id === 3 && i >= 98;
    cau.push(db.prepare('INSERT INTO voucher_ma (ma,bo,stt,bo_luc,bo_ly_do) VALUES (?,?,?,?,?)').bind(maCua(b.id, i), b.id, i + 1, bo ? luc : null, bo ? 'In hỏng' : null));
  } });
  for (const g of ghi) cau.push(db.prepare('INSERT OR IGNORE INTO voucher_don (ma,don,ghi_chu,thay_luc) VALUES (?,?,?,?)').bind(g.ma, g.don, g.chu, luc));
  for (let i = 0; i < cau.length; i += 100) await db.batch(cau.slice(i, i + 100));

  // Tờ CSKH đã đính cho khách: gắn đơn, đang chờ đơn, chờ quá lâu, và mã đã đính mà đơn khách khác lại ghi.
  await damBao(db, now);
  const conLai = cho.filter((d) => !ghi.some((g) => g.don === d.id)).reverse(), khachCho = [...new Map(ds.filter((d) => d.status === 3).map((d) => [soSdt(d.sdt), d])).values()].filter((d) => !conLai.some((x) => soSdt(x.sdt) === soSdt(d.sdt)));
  const dinh: [number, number, D, boolean, number][] = [[1, 60, conLai[0], true, 12], [2, 60, khachCho[0], false, 35], [1, 61, conLai[1], true, 150], [3, 60, khachCho[1], false, 260], [2, 61, conLai[2], true, 1500], [3, 61, khachCho[2], false, 4 * 1440 + 90], [1, 62, conLai[3], true, 2900]];
  const them: D1PreparedStatement[] = [];
  for (const [b, i, d, coDon, phut] of dinh.sort((x, y) => y[4] - x[4])) {
    const m = maCua(b, i), t = now - phut * 60000, ai = { boi: phut % 2 ? 'Nhân viên demo B' : 'Nhân viên demo A', boiId: 'demo' };
    them.push(cauSu(db, { ma: m, viec: 'kiem', ...ai, chu: 'Chưa dùng, đính được cho khách' }, t - 60000),
      db.prepare('INSERT INTO voucher_dinh (ma,pos,sdt,ten,don,tu,boi,boi_id,luc,gan_luc) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(m, d.pos, soSdt(d.sdt), d.ten, coDon ? d.id : null, coDon ? 'tu_dong' : null, ai.boi, ai.boiId, mocGio(t), coDon ? mocGio(t + 6 * 60000) : null),
      cauSu(db, { ma: m, viec: 'dinh', ...ai, pos: d.pos, sdt: soSdt(d.sdt), ten: d.ten, chu: 'Chờ đơn' }, t));
    if (coDon) them.push(cauSu(db, { ma: m, viec: 'gan_don', boi: 'Web', don: d.id, sdt: soSdt(d.sdt), ten: d.ten, chu: 'Đơn về web, tự gắn' }, t + 6 * 60000));
  }
  them.push(db.prepare('INSERT OR IGNORE INTO voucher_don (ma,don,ghi_chu,thay_luc) VALUES (?,?,?,?)').bind(maCua(1, 61), khac(conLai[1]).id, `đổi ${dung(1, 61)}, tặng ${BO_AO[0].ten}`, luc));
  await db.batch(them);
  await seedDienTu(db, ds, now);
  await capNhatLichSu(db, now);
  return true;
}

/** Ba loại voucher điện tử ẢO: đang chạy, chưa tới ngày, đã hết hạn. Mức giảm bịa. */
const MUC_AO: MucGiam[] = [{ tu: 1e6, tuHon: false, den: 2e6, denHet: false, giam: 30000 }, { tu: 2e6, tuHon: false, den: 5e6, denHet: false, giam: 80000 }, { tu: 5e6, tuHon: false, den: null, denHet: false, giam: 200000 }];
const LOAI_AO = [{ id: 11, ten: 'Cảm ơn khách', dau: 'VD9-', tu: -5, han: 40 }, { id: 12, ten: 'Chào tháng mới', dau: 'VS9-', tu: 20, han: 50 }, { id: 13, ten: 'Tri ân tháng trước', dau: 'VX9-', tu: -40, han: -3 }] as const;
async function seedDienTu(db: D1Database, don: readonly D[], now: number): Promise<void> {
  const nay = todayVn(now), luc = mocGio(now).slice(0, 19), { TRUOC_AO, SAU_AO } = await import('@/lib/demo/voucher-hinh'), ma = maAo(330).slice(300);
  for (const s of BANG_DIEN_TU) { const t = /EXISTS (\w+) \(/.exec(s)?.[1]; if (t && s.startsWith('CREATE TABLE')) await db.prepare(`DROP TABLE IF EXISTS ${t}`).run(); }
  await taoBangDt(db);
  const cau: D1PreparedStatement[] = [];
  for (const l of LOAI_AO) {
    cau.push(db.prepare("INSERT INTO voucher_bo (id,ten,dau,tu_khoa,han,tao_luc) VALUES (?,?,?,'[]',?,?)").bind(l.id, l.ten, l.dau, addDays(nay, l.han), luc), db.prepare("INSERT INTO voucher_dt_bo (bo,tu,muc,qua) VALUES (?,?,?,'')").bind(l.id, addDays(nay, l.tu), JSON.stringify(MUC_AO)));
    for (const [mat, anh] of [['truoc', TRUOC_AO], ['sau', SAU_AO]]) cau.push(db.prepare("INSERT INTO voucher_dt_form (bo,mat,loai,anh,luc) VALUES (?,?,'image/png',?,?)").bind(l.id, mat, anh, luc));
  }
  // Khách đã nhận hàng, mỗi khách một mã. Tình huống: chưa dùng, đã dùng đúng khách, dùng cho khách khác, đã huỷ, chưa tới ngày, quá hạn.
  const khach = [...new Map(don.filter((d) => d.status === 3 && d.ten).map((d) => [soSdt(d.sdt), d])).values()].slice(-40), tt = ['', 'dung', '', 'huy', 'dung', '', 'sai', '', 'dung', ''];
  const stt = new Map<number, number>();
  let n = 0;
  const cap = (bo: number, d: D, phut: number, x = '') => {
    const m = ma[n++], t = now - phut * 60000, ai = { boi: n % 2 ? 'Nhân viên demo A' : 'Nhân viên demo B', boiId: 'demo' }, so = (stt.get(bo) ?? 0) + 1; stt.set(bo, so);
    cau.push(db.prepare('INSERT INTO voucher_ma (ma,bo,stt,bo_luc,bo_ly_do) VALUES (?,?,?,?,?)').bind(m, bo, so, x === 'huy' ? mocGio(t + 9 * 60000) : null, x === 'huy' ? 'Huỷ' : null),
      db.prepare('INSERT INTO voucher_dien_tu (ma,bo,pos,sdt,ten,lan,boi,boi_id,luc) VALUES (?,?,?,?,?,1,?,?,?)').bind(m, bo, d.pos, soSdt(d.sdt), d.ten, ai.boi, ai.boiId, mocGio(t)),
      cauSu(db, { ma: m, viec: 'tao', ...ai, pos: d.pos, sdt: soSdt(d.sdt), ten: d.ten }, t));
    if (x === 'huy') cau.push(cauSu(db, { ma: m, viec: 'huy', ...ai, pos: d.pos, sdt: soSdt(d.sdt), ten: d.ten }, t + 9 * 60000));
    if (x !== 'dung' && x !== 'sai') return;
    const mua = x === 'sai' ? khach.find((k) => k.id !== d.id && k.pos === d.pos && k !== d) ?? d : d, sdt = soSdt(mua.sdt), t2 = t + 70 * 60000;
    cau.push(cauSu(db, { ma: m, viec: x === 'sai' ? 'kiem_sai' : 'kiem', ...ai, pos: mua.pos, sdt, ten: mua.ten, chu: x === 'sai' ? 'Sai khách' : 'Đúng khách' }, t2 - 60000),
      db.prepare('INSERT INTO voucher_dinh (ma,pos,sdt,ten,don,tu,boi,boi_id,luc,gan_luc) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(m, mua.pos, sdt, mua.ten, null, null, ai.boi, ai.boiId, mocGio(t2), null),
      cauSu(db, { ma: m, viec: 'dinh', ...ai, pos: mua.pos, sdt, ten: mua.ten, chu: x === 'sai' ? 'Sai khách' : 'Chờ đơn' }, t2));
  };
  khach.slice(0, 10).forEach((d, i) => cap(11, d, 3000 - i * 260, tt[i]));
  khach.slice(10, 13).forEach((d, i) => cap(12, d, 400 - i * 90));
  khach.slice(13, 15).forEach((d, i) => cap(13, d, 30 * 1440 + i * 60));
  for (let i = 0; i < cau.length; i += 50) await db.batch(cau.slice(i, i + 50));
  quenKho(db);
}
