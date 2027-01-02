// Đính một tờ voucher cho khách, gỡ, và tìm khách để đính (28/12/2026, docs/plans/2026-12-28-voucher-dinh-don). Không ghi gì lên Pancake, không gọi Pancake.
import { allowedPos, NO_POS } from '@/lib/auth/access';
import { openPhoneRef } from '@/lib/auth/phone-privacy';
import type { SessionUser } from '@/lib/auth/auth';
import { ORDER_STATUS } from '@/lib/pancake/pancake';
import { canAccessCustomer, findCustomersAndOrders } from '@/lib/reports/customer-find';
import { posShortName } from '@/lib/shared/pos-short';
import { vnDayStartUtc } from '@/lib/shared/report-time';
import { phoneVariants } from '@/lib/shared/search-query';
import { shownPhone } from '@/lib/shared/tim-ban-ghi';
import { chuCanhBao, moKhach, xemDuocDt, xetDt, type KemDienTu } from '@/lib/voucher/dien-tu-kiem';
import { donCho } from '@/lib/voucher/dinh';
import { capNhatLichSu, cauSu, cuaAi, damBao, gioVn, mocGio } from '@/lib/voucher/lich-su';
import { ganDonCho } from '@/lib/voucher/moc-dong-bo';
import { docDon, goDinhDuoc, khoaTo, napVoucher, NHO_SEP, thayPos, toTheoKhoa, type DinhXem, type Nap } from '@/lib/voucher/so-lieu';
import { CHUA_BAT, dangCho, dinhDuoc, kemDinh, kiemMaTo, MOT_MA, motCum, saiMa, timTo, type Loi, type TraLoi } from '@/lib/voucher/thao-tac';
import { tien, timMuc } from '@/lib/voucher/muc-giam';
import { conSong, DON_CHET, ngayVn, soSdt, type Dinh, type Don, type KetQuaTo } from '@/lib/voucher/trang-thai';

export type DonChon = { id: string; so: string; gio: string; trangThai: string; /** Tiền hàng trước giảm, để đối chiếu mức giảm của voucher điện tử. */ giaTri: number };
export type KhachXem = { ref: string; ten: string; sdt: string; pos: string; tenPos: string; don: DonChon[] };
export type TimKhach = { khach: KhachXem[]; soMoi: { sdt: string; pos: { pos: string; ten: string }[] } | null; goiY: string | null };
/** `canSua` = ô phải chọn lại; `chonDon` = khách có đơn hôm nay mà người bấm chưa nói gắn đơn nào. */
export type KetQuaDinh = Loi & { ok: boolean; to: string | null; canSua: 'ma' | 'khach' | 'don' | null; chonDon: DonChon[] | null; goDuoc: boolean; goNhac: string | null; dinh: DinhXem | null; /** Chỉ có khi mã là voucher điện tử. */ dienTu?: KemDienTu };

/** Đơn còn sống khách tạo hôm nay (giờ Việt Nam), mới nhất trước. Khoá "<pos>|<sđt>". */
async function donHomNay(db: D1Database, ds: { pos: string; sdt: string }[], homNay: string): Promise<Map<string, DonChon[]>> {
  const ra = new Map<string, DonChon[]>(), so = ds.flatMap((x) => [...new Set([x.sdt, ...phoneVariants(x.sdt)])].map((s) => [x.pos, s]));
  if (!so.length) return ra;
  const r = await db.prepare(`SELECT o.id,o.pos_id,o.source_order_id,o.phone,o.created_at,o.status_code,o.current_total FROM json_each(?) s CROSS JOIN raw_pos_orders o ON o.pos_id=json_extract(s.value,'$[0]') AND o.phone=json_extract(s.value,'$[1]')
    WHERE o.created_at>=? AND COALESCE(o.status_code,0) NOT IN (${DON_CHET.join(',')}) ORDER BY o.created_at DESC`).bind(JSON.stringify(so), vnDayStartUtc(homNay)).all<{ id: string; pos_id: string; source_order_id: string; phone: string; created_at: string; status_code: number | null; current_total: number | null }>();
  for (const o of r.results) {
    const khoa = `${o.pos_id}|${soSdt(o.phone)}`, co = ra.get(khoa) ?? [];
    if (!co.some((x) => x.id === o.id)) co.push({ id: o.id, so: o.source_order_id, gio: gioVn(o.created_at), trangThai: ORDER_STATUS[Number(o.status_code ?? 0)] ?? '', giaTri: Number(o.current_total ?? 0) });
    ra.set(khoa, co);
  }
  return ra;
}

/** Tìm khách bằng vài số điện thoại hoặc vài chữ của tên: đúng đường tìm khách sẵn có, đúng quyền của nó. Số luôn che, `ref` là số đã mã hoá. */
export async function timKhach(db: D1Database, u: SessionUser, q: string, now = Date.now()): Promise<TraLoi<TimKhach>> {
  const chu = q.trim().slice(0, 60), so = chu.replace(/\D/g, ''), laSo = /^\+?[\d\s().-]+$/.test(chu), ghi = `Tìm khách để đính voucher: ${laSo ? `số •••${so.slice(-3)}` : 'theo tên'}`;
  if (laSo ? so.length < 3 : chu.length < 2) return { body: { khach: [], soMoi: null, goiY: 'Gõ từ 3 số điện thoại, hoặc từ 2 chữ của tên.' }, ghi };
  // Không dò mã vận đơn trong ruột đơn: ở đây chỉ cần khách.
  const { customers } = await findCustomersAndOrders(db, u, chu, { trackingBudgetMs: 0 });
  const mo = await Promise.all(customers.map(async (c) => ({ c, sdt: soSdt((await openPhoneRef(c.ref))?.phone) }))), homNay = ngayVn(new Date(now).toISOString());
  const don = await donHomNay(db, mo.map((x) => ({ pos: x.c.posId, sdt: x.sdt })), homNay);
  const khach = mo.map(({ c, sdt }) => ({ ref: c.ref, ten: c.name, sdt: c.maskedPhone, pos: c.posId, tenPos: posShortName(c.posId), don: don.get(`${c.posId}|${sdt}`) ?? [] }));
  const du = phoneVariants(chu)[0], soDu = du ? soSdt(du) : null;
  // Gõ đủ số thì đính được kể cả khi chưa có hồ sơ hoặc khách của người khác; không nói thêm điều gì về số đó.
  const soMoi = soDu && !khach.length ? { sdt: soDu, pos: allowedPos(u).filter((p) => p !== NO_POS).map((pos) => ({ pos, ten: posShortName(pos) })) } : null;
  return { body: { khach, soMoi, goiY: khach.length ? null : soMoi ? 'Chưa thấy khách này. Chọn cửa hàng rồi đính bằng số vừa gõ.' : 'Không thấy khách nào. Gõ đủ số điện thoại để đính cho khách mới.' }, ghi: `${ghi}, ${khach.length} khách` };
}

export type VaoDinh = { ma: string; ref?: string; sdt?: string; pos?: string; /** undefined = chưa nói, null = để chờ đơn. */ don?: string | null; /** Voucher điện tử: đã thấy câu đỏ mà vẫn dùng. */ vanDung?: boolean; giaTri?: number | null };
const RONG = { to: null, canSua: null, chonDon: null, goDuoc: false, goNhac: null, dinh: null };

export async function dinhMa(db: D1Database, u: SessionUser, vao: VaoDinh, now = Date.now(), lan = 1): Promise<TraLoi<KetQuaDinh>> {
  const nap = await napVoucher(db, now);
  let to: string | null = null;
  const tra = (l: Loi, ghi: string, them: Partial<KetQuaDinh> = {}): TraLoi<KetQuaDinh> => ({ body: { ok: false, ...l, ...RONG, to, ...them }, ghi: `Đính voucher${to ? ` tờ số ${to}` : ''}: ${ghi}` });
  if (!nap) return tra(CHUA_BAT, 'chưa nạp mã');
  const cho = dangCho(u, now), cum = motCum(nap, u, vao.ma);
  if (cho) return tra(cho, 'sai nhiều lần, đang phải chờ');
  if (cum === null) return tra({ ...MOT_MA, tieuDe: 'Mỗi lần chỉ đính một mã' }, 'có hơn một cụm chữ', { canSua: 'ma' });
  const k = timTo(nap, cum);
  if (!k) return tra(saiMa(nap, u, cum, now), 'mã không có trong danh sách', { canSua: 'ma' });
  to = khoaTo(k.to);

  // Khách: chọn từ danh sách tìm (ref), hoặc gõ đủ số và chọn cửa hàng.
  const moRef = vao.ref ? await openPhoneRef(vao.ref) : vao.sdt && vao.pos ? { posId: vao.pos, phone: phoneVariants(vao.sdt)[0] ?? '' } : null, sdt = soSdt(moRef?.phone);
  // Mã tham chiếu từ hồ sơ khách có khi gồm nhiều cửa hàng: lấy cửa hàng đầu tiên người này được xem.
  const mo = moRef && moRef.posId.includes(',') ? { ...moRef, posId: (await moKhach(u, vao))[0]?.pos ?? moRef.posId } : moRef;
  if (!mo || !sdt) return tra({ mau: 'luu_y', tieuDe: 'Chọn khách trước khi đính', dong: ['Tìm lại khách rồi chọn trong danh sách.'] }, 'chưa có khách', { canSua: 'khach' });
  if (!thayPos(u)(mo.posId) || mo.posId === NO_POS) return tra({ mau: 'xau', tieuDe: 'Cửa hàng này không thuộc phạm vi của bạn', dong: [] }, 'cửa hàng ngoài phạm vi', { canSua: 'khach' });
  const pos = mo.posId, dt = k.dt ? xetDt(nap, u, k, { mua: [{ pos, sdt, phone: mo.phone }], giaTri: vao.giaTri ?? null, thay: await xemDuocDt(db, u, k) }) : null, cungKhach = (d: Pick<Dinh, 'sdt' | 'pos'>) => d.sdt === sdt && d.pos === pos;

  if (k.dinh) {
    if (!cungKhach(k.dinh)) { const r = dt ?? kiemMaTo(nap, u, k); return tra({ mau: 'xau', tieuDe: r.tieuDe, dong: r.dong }, 'đã đính cho khách khác', { ...xem(nap, u, k), canSua: 'ma', ...(dt ? { dienTu: dt.kem } : {}) }); }
    // Gửi lại cùng mã cùng khách: không ghi thêm. Đang chờ đơn mà lần này chọn đơn thì gắn luôn.
    if (!vao.don || vao.don === k.donDoi?.id || k.donDoi) return tra({ mau: 'tot', tieuDe: 'Mã này đã đính cho khách này rồi', dong: ['Không cần làm gì nữa.'] }, 'đã đính cho chính khách này', { ok: true, ...xem(nap, u, k) });
  } else if (dt) {
    const { kem, ...r } = dt;
    if (!kem.dungDuoc) return tra(r, `không dùng được (${k.tt})`, { canSua: 'ma', dienTu: kem });
    // Sai khách, quá hạn, chưa tới ngày: người bấm phải thấy câu đỏ rồi mới dùng được. App bản cũ không biết câu này thì dừng ở đây.
    if (kem.canhBao.length && vao.vanDung !== true) return tra(r, `báo đỏ: ${chuCanhBao(kem.canhBao)}`, { dienTu: kem });
  } else if (!dinhDuoc(nap, k)) {
    const r = kiemMaTo(nap, u, k);
    return tra(k.ngauNhien ? { mau: r.mau, tieuDe: r.tieuDe, dong: r.dong } : { mau: 'luu_y', tieuDe: 'Loại quà này chưa bật phát ngẫu nhiên', dong: ['Ghi ĐỔI + mã vào ghi chú đơn như trước.'] }, `không đính được (${k.tt})`, { canSua: 'ma' });
  }

  const coQuyen = await canAccessCustomer(db, u, pos, mo.phone);
  // Khách ngoài quyền xem thì không cho biết khách có đơn hay không: để chờ, web tự gắn.
  const homNay = coQuyen ? (await donHomNay(db, [{ pos, sdt }], nap.homNay)).get(`${pos}|${sdt}`) ?? [] : [];
  let don: Don | null = null;
  if (vao.don) {
    don = homNay.some((d) => d.id === vao.don) ? (await docDon(db, [vao.don])).get(vao.don) ?? null : null;
    if (!don || !conSong(don)) return tra({ mau: 'luu_y', tieuDe: 'Đơn này không gắn được', dong: ['Chỉ gắn đơn khách tạo hôm nay, còn sống. Chọn đơn khác hoặc để chờ đơn.'] }, 'đơn không hợp lệ', { canSua: 'don', chonDon: homNay });
  } else if (vao.don === undefined && homNay.length) return tra({ mau: 'luu_y', tieuDe: 'Khách có đơn hôm nay, gắn vào đơn nào?', dong: ['Chọn đơn, hoặc để chờ đơn mới.'] }, 'hỏi đơn hôm nay', { canSua: 'don', chonDon: homNay });

  await damBao(db, now);
  const ten = coQuyen ? (await db.prepare('SELECT name FROM pos_customers WHERE pos_id=? AND phone IN (SELECT value FROM json_each(?)) AND name IS NOT NULL LIMIT 1').bind(pos, JSON.stringify([...new Set([mo.phone, sdt, ...phoneVariants(sdt)])])).first<{ name: string }>())?.name?.trim() || don?.ten || '' : '';
  const luc = mocGio(now), ai = cuaAi(u), cu = nap.dinh.get(k.to.ma) ?? null, moi = !k.dinh;
  if (moi) {
    // Chỉ đè lên chỗ đính cũ đã hết hiệu lực mà mình vừa đọc. Hai người bấm cùng lúc thì một người được, người kia đọc lại và nhận câu đúng.
    const dung: [string, ...string[]] = ['EXISTS (SELECT 1 FROM voucher_dinh WHERE ma=? AND luc=? AND sdt=? AND COALESCE(boi_id,\'\')=?)', k.to.ma, luc, sdt, ai.boiId ?? ''];
    await db.batch([
      db.prepare(`INSERT INTO voucher_dinh (ma,pos,sdt,ten,don,tu,boi,boi_id,luc,gan_luc,bo_qua) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM voucher_ma WHERE ma=? AND bo_luc IS NOT NULL) ON CONFLICT(ma) DO UPDATE SET pos=excluded.pos,sdt=excluded.sdt,ten=excluded.ten,don=excluded.don,tu=excluded.tu,boi=excluded.boi,boi_id=excluded.boi_id,luc=excluded.luc,gan_luc=excluded.gan_luc,bo_qua=excluded.bo_qua WHERE voucher_dinh.luc=?`)
        .bind(k.to.ma, pos, sdt, ten, don?.id ?? null, don ? 'chon' : null, ai.boi, ai.boiId, luc, don ? luc : null, JSON.stringify(don ? [] : homNay.map((d) => d.id)), k.to.ma, cu?.luc ?? ''),
      // Câu trả lời cho lần đính trước không áp cho lần này.
      db.prepare(`DELETE FROM voucher_quyet WHERE ma=? AND loai IN ('dinh_khac','cho_don') AND ${dung[0]}`).bind(k.to.ma, ...dung.slice(1)),
      cauSu(db, { ma: k.to.ma, viec: 'dinh', ...ai, don: don?.id, pos, sdt, ten, chu: [dt?.kem.canhBao.length ? `Vẫn dùng: ${chuCanhBao(dt.kem.canhBao)}` : '', don ? 'Gắn luôn vào đơn' : 'Chờ đơn'].filter(Boolean).join(' · ') }, now, dung),
    ]);
  } else if (don) {
    await db.batch([
      db.prepare("UPDATE voucher_dinh SET don=?,tu='chon',gan_luc=? WHERE ma=? AND luc=? AND don IS NULL").bind(don.id, luc, k.to.ma, k.dinh!.luc),
      cauSu(db, { ma: k.to.ma, viec: 'gan_don', ...ai, don: don.id, pos, sdt, ten, chu: 'Chọn đơn' }, now, ['EXISTS (SELECT 1 FROM voucher_dinh WHERE ma=? AND don=? AND gan_luc=?)', k.to.ma, don.id, luc]),
    ]);
  }
  if (!don) await ganDonCho(db, pos, now);
  await capNhatLichSu(db, now, k.to.ma);

  const sau = await napVoucher(db, now), s = sau?.theoMa.get(k.to.ma);
  if (!sau || !s?.dinh || !cungKhach(s.dinh) || (moi && s.dinh.luc !== luc)) {
    if (lan < 2) return dinhMa(db, u, vao, now, lan + 1);
    return tra({ mau: 'luu_y', tieuDe: 'Mã này vừa có người dùng', dong: ['Kiểm lại mã để xem.'] }, 'vừa có người dùng', { canSua: 'ma' });
  }
  const x = xem(sau, u, s);
  if (dt) {
    const l = nap.dt.loai.get(k.to.bo), gt = don ? homNay.find((d) => d.id === don.id)?.giaTri : vao.giaTri, m = l && gt ? timMuc(l.muc, gt) : null;
    return tra({ mau: 'tot', tieuDe: `Đã dùng cho ${ten || shownPhone(sdt, u.role)}`, dong: [l?.muc.length ? (m ? `Nhập giảm ${tien(m.giam)} vào đơn trên Pancake.` : gt ? 'Chưa đủ mức giảm.' : 'Nhớ nhập giảm giá vào đơn trên Pancake.') : `Nhớ thêm quà ${l?.qua || nap.bo.get(k.to.bo)?.ten || ''} vào đơn.`, x.dinh?.don ? `Đã gắn đơn ${x.dinh.don.so}.` : 'Đang chờ đơn: đơn về web thì tự gắn.'] },
      `voucher điện tử, xong${dt.kem.canhBao.length ? `, vẫn dùng: ${chuCanhBao(dt.kem.canhBao)}` : ''}`, { ok: true, ...x, dienTu: { ...dt.kem, dungDuoc: false, giam: m?.giam ?? null } });
  }
  return tra({ mau: 'tot', tieuDe: `Đã đính cho ${ten || shownPhone(sdt, u.role)}`, dong: [`Nhớ thêm quà ${nap.bo.get(k.to.bo)?.ten ?? ''} vào đơn.`, x.dinh?.don ? `Đã gắn đơn ${x.dinh.don.so}.` : 'Đang chờ đơn: đơn về web thì tự gắn.'] },
    `xong, ${s.dinh.don ? `đơn ${s.donDoi?.so ?? ''} (${posShortName(pos)})` : `chờ đơn (${posShortName(pos)})`}`, { ok: true, ...x });
}
const xem = (nap: Nap, u: SessionUser, k: KetQuaTo) => { const x = kemDinh(nap, u, k, new Map()); return { goDuoc: x.goDuoc, goNhac: x.goNhac, dinh: x.dinh }; };

/** Gỡ chỗ đính. Không gỡ được vẫn trả 200 kèm câu giải thích, như gỡ tờ phát nhầm. */
export async function goDinh(db: D1Database, u: SessionUser, khoa: string, now = Date.now()): Promise<TraLoi<KetQuaDinh>> {
  const nap = await napVoucher(db, now), k = nap && toTheoKhoa(nap, khoa);
  const tra = (ok: boolean, mau: Loi['mau'], tieuDe: string, dong: string[], ghi: string, ma?: number): TraLoi<KetQuaDinh> => ({ ma, body: { ok, mau, tieuDe, dong, ...RONG, to: k ? khoa : null }, ghi: `Gỡ đính voucher tờ số ${k ? khoa : '?'}: ${ghi}` });
  if (!nap || !k) return tra(false, 'xau', 'Không thấy tờ này', [], 'không có tờ', 404);
  // Bấm đúp nút Gỡ, hoặc đơn gắn đã huỷ: mã không còn bị giữ.
  if (!k.dinh) return tra(true, 'luu_y', 'Tờ này không còn đính cho ai', ['Không phải gỡ nữa.'], 'không đính cho ai');
  const vi = goDinhDuoc(nap, u, k.dinh), d = k.dinh;
  if (vi) { const r = tra(false, 'xau', vi === 'qua_ngay' ? 'Chỉ gỡ được mã đính trong hôm nay' : 'Tờ này do người khác đính', [`${NHO_SEP} gỡ.`], vi === 'qua_ngay' ? 'quá ngày' : 'ngoài phạm vi', 403); r.body.goNhac = NHO_SEP; return r; }
  await damBao(db, now);
  const con: [string, ...string[]] = ['EXISTS (SELECT 1 FROM voucher_dinh WHERE ma=? AND luc=?)', k.to.ma, d.luc];
  const r = await db.batch([
    cauSu(db, { ma: k.to.ma, viec: 'go', ...cuaAi(u), don: d.don, pos: d.pos, sdt: d.sdt, ten: d.ten }, now, con),
    db.prepare(`DELETE FROM voucher_quyet WHERE ma=? AND (loai='dinh_khac' OR don=?) AND ${con[0]}`).bind(k.to.ma, donCho(d).id, ...con.slice(1)),
    db.prepare('DELETE FROM voucher_dinh WHERE ma=? AND luc=?').bind(k.to.ma, d.luc),
  ]);
  if (!Number(r[2].meta.changes)) return tra(true, 'luu_y', 'Tờ này vừa có người gỡ', [], 'vừa có người gỡ');
  await capNhatLichSu(db, now, k.to.ma);
  const sau = (await napVoucher(db, now))?.theoMa.get(k.to.ma);
  return tra(true, sau?.tt === 'doi' ? 'luu_y' : 'tot', k.dt ? 'Đã gỡ, mã dùng lại được' : `Đã gỡ tờ số ${k.to.stt}`, [sau?.tt === 'doi' ? 'Ghi chú một đơn vẫn còn mã này, nên mã vẫn tính là đã dùng.' : 'Mã dùng lại được.', ...(k.donDoi ? [`Bỏ quà ra khỏi đơn ${k.donDoi.so} nếu đã thêm.`] : [])], 'xong');
}
