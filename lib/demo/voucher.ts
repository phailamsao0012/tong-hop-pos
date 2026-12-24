// Voucher giấy ẢO cho bản demo (24/12/2026): 300 mã giả gắn vào đơn ảo có sẵn, đủ mọi tình huống ở trang Voucher (đã đổi, đang giữ, một mã
// hai đơn, khách khác, quên thêm quà, đơn đổi bị huỷ, mã ghi sai...). Sinh tất định, không người thật, không mã thật.
import { addDays, todayVn } from '@/lib/shared/report-time';
import { taoBangVoucher } from '@/lib/voucher/bang';
import { chuaGui, soSdt, type Don } from '@/lib/voucher/trang-thai';

const CHU = 'ACDEFHJKMNPRTUVWXY3479', SO_TO = 100;
export const BO_AO = [
  { id: 1, ten: 'Quà tặng A 1 kg', dau: 'VC-QA-', tuKhoa: ['quà tặng a'], phat: 78, doi: 19 },
  { id: 2, ten: 'Quà tặng B 500 g', dau: 'VC-QB-', tuKhoa: ['quà tặng b'], phat: 64, doi: 11 },
  { id: 3, ten: 'Quà tặng C 1 lít', dau: 'VC-QC-', tuKhoa: ['quà tặng c'], phat: 44, doi: 7 },
] as const;

/** 300 mã giả, mã nào cũng có cả chữ lẫn số. */
export function maAo(): string[] {
  let hat = 20261224;
  const ra = new Set<string>();
  while (ra.size < BO_AO.length * SO_TO) {
    let s = '';
    for (let i = 0; i < 6; i++) { hat = (hat * 1103515245 + 12345) % 2147483648; s += CHU[Math.floor((hat / 2147483648) * CHU.length)]; }
    if (/\d/.test(s) && /[A-Z]/.test(s)) ra.add(s);
  }
  return [...ra];
}

type D = Pick<Don, 'id' | 'status'> & { sdt: string; tao: string };
/** Nạp voucher ảo khi chưa có hoặc đơn ảo đã làm mới. false = đơn ảo chưa kéo về đủ, lần sau thử lại. */
export async function seedVoucher(db: D1Database, now = Date.now()): Promise<boolean> {
  await taoBangVoucher(db);
  const con = await db.prepare('SELECT (SELECT COUNT(*) FROM voucher_ma) AS ma, (SELECT COUNT(*) FROM voucher_don v JOIN raw_pos_orders o ON o.id=v.don) AS don').first<{ ma: number; don: number }>();
  if (Number(con?.ma) && Number(con?.don)) return true;
  const nay = todayVn(now), moc = (d: number) => `${addDays(nay, -d)}T00:00:00`;
  const ds = (await db.prepare("SELECT id,phone AS sdt,created_at AS tao,status_code AS status FROM raw_pos_orders WHERE created_at>=? AND phone IS NOT NULL AND phone<>'' ORDER BY created_at,id").bind(moc(42)).all<D>()).results;
  const daGiao = (d: D) => d.status === 3 || d.status === 16, theoSdt = new Map<string, D[]>();
  for (const d of ds) theoSdt.set(soSdt(d.sdt), [...(theoSdt.get(soSdt(d.sdt)) ?? []), d]);
  // Khách mua lại: đơn đầu đã giao (đơn phát), đơn sau cách ít nhất 4 ngày (đơn đổi quà).
  const cap = [...theoSdt.values()].flatMap((x) => { const a = x.find(daGiao), b = a && x.find((d) => d.tao > `${addDays(a.tao.slice(0, 10), 4)}T` && d.status !== 4 && d.status !== 5 && d.status !== 6 && d.status !== 7); return a && b ? [{ a, b }] : []; })
    .sort((x, y) => x.b.tao.localeCompare(y.b.tao));
  const mot = [...theoSdt.values()].flatMap((x) => (x.length === 1 && daGiao(x[0]) ? [x[0]] : [])), cho = ds.filter((d) => chuaGui(d as unknown as Don) && d.tao >= moc(4)), huy = ds.filter((d) => d.status === 6 && d.tao >= moc(8));
  const tongPhat = BO_AO.reduce((s, b) => s + b.phat, 0), tongDoi = BO_AO.reduce((s, b) => s + b.doi, 0);
  if (cap.length < tongDoi + 6 || mot.length < tongPhat || cho.length < 16 || huy.length < 1) return false;

  const ma = maAo(), luc = new Date(now).toISOString().slice(0, 19), lay = <T>(a: T[], i: number, n: number) => a[Math.floor((i * a.length) / n)];
  const cau: D1PreparedStatement[] = ['voucher_quyet', 'voucher_don', 'voucher_ma', 'voucher_bo'].map((t) => db.prepare(`DELETE FROM ${t}`));
  for (const b of BO_AO) cau.push(db.prepare('INSERT INTO voucher_bo (id,ten,dau,tu_khoa,han,tao_luc) VALUES (?,?,?,?,?,?)').bind(b.id, b.ten, b.dau, JSON.stringify(b.tuKhoa), addDays(nay, 32), luc));
  const phat = new Map<string, D>(), nayPhat = new Map<string, string>(), ghi: { ma: string; don: string; chu: string }[] = [], maCua = (b: number, i: number) => ma[(b - 1) * SO_TO + i], dau = (b: number) => BO_AO[b - 1].dau;
  let iCap = 0, iMot = 0;
  for (const b of BO_AO) for (let i = 0; i < b.phat; i++) {
    const m = maCua(b.id, i), doi = i < b.doi, { a, b: sau } = doi ? cap[iCap++] : { a: lay(mot, iMot++, tongPhat), b: null };
    // Hai phần phát ở trang, một phần ghi mã vào ghi chú lúc gói hàng.
    if (i % 3 === 2) ghi.push({ ma: m, don: a.id, chu: `kèm ${dau(b.id)}${m}` }); else phat.set(m, a);
    if (sau) ghi.push({ ma: m, don: sau.id, chu: `ĐỔI ${dau(b.id)}${m}, tặng ${b.ten}` });
  }
  // Các tình huống "Cần xem", mỗi loại một tờ.
  const la = cap.slice(iCap), dung = (b: number, i: number) => `${dau(b)}${maCua(b, i)}`, kip = la.filter((x) => chuaGui(x.b as unknown as Don)), xong = la.filter((x) => !kip.includes(x));
  ghi.push({ ma: maCua(1, 0), don: cho[7].id, chu: `đổi ${dung(1, 0)}, tặng ${BO_AO[0].ten}` }); // một mã hai đơn
  ghi.push({ ma: maCua(2, 40), don: cho[1].id, chu: `đổi voucher ${maCua(2, 40)}, tặng ${BO_AO[1].ten}` }); // khách khác cầm mã
  if (kip.length) { phat.set(maCua(3, 80), kip[0].a); ghi.push({ ma: maCua(3, 80), don: kip[0].b.id, chu: `đổi ${dung(3, 80)}` }); } // đơn chưa gửi mà chưa ghi quà
  ghi.push({ ma: maCua(1, 90), don: cho[2].id, chu: `đổi ${dung(1, 90)}, tặng ${BO_AO[0].ten}` }); // tờ chưa ghi là đã phát
  ghi.push({ ma: maCua(2, 41), don: huy[0].id, chu: `đổi ${dung(2, 41)}, tặng ${BO_AO[1].ten}` }); // đơn đổi quà bị huỷ
  if (xong.length) ghi.push({ ma: maCua(3, 81), don: xong[0].a.id, chu: dung(3, 81) }, { ma: maCua(3, 81), don: xong[0].b.id, chu: `đổi ${dung(3, 81)}, tặng ${BO_AO[2].ten}` }); // đơn trước chỉ ghi mã
  const sai = `${maCua(1, 45).slice(0, 5)}${maCua(1, 45)[5] === 'A' ? 'C' : 'A'}`;
  if (!ma.includes(sai)) ghi.push({ ma: sai, don: cho[3].id, chu: `đổi ${dau(1)}${sai}, tặng ${BO_AO[0].ten}` }); // đọc sai một ký tự
  // Sáu tờ vừa phát ở trang trong hôm nay, cho các đơn đang chờ gửi.
  ([[1, 91], [2, 90], [1, 92], [3, 90], [1, 93], [2, 91]] as const).forEach(([b, i], n) => { phat.set(maCua(b, i), cho[cho.length - 1 - n]); nayPhat.set(maCua(b, i), new Date(now - (4 + n * 9) * 60000).toISOString().slice(0, 19)); });

  BO_AO.forEach((b) => { for (let i = 0; i < SO_TO; i++) {
    const m = maCua(b.id, i), p = phat.get(m) ?? null, bo = b.id === 3 && i >= 98;
    cau.push(db.prepare('INSERT INTO voucher_ma (ma,bo,stt,don_phat,phat_luc,phat_boi,sdt,bo_luc,bo_ly_do) VALUES (?,?,?,?,?,?,?,?,?)').bind(m, b.id, i + 1, p?.id ?? null, nayPhat.get(m) ?? p?.tao.slice(0, 19) ?? null, p ? 'Kho (demo)' : null, p ? soSdt(p.sdt) : null, bo ? luc : null, bo ? 'In hỏng' : null));
  } });
  for (const g of ghi) cau.push(db.prepare('INSERT OR IGNORE INTO voucher_don (ma,don,ghi_chu,thay_luc) VALUES (?,?,?,?)').bind(g.ma, g.don, g.chu, luc));
  for (let i = 0; i < cau.length; i += 100) await db.batch(cau.slice(i, i + 100));
  return true;
}
