// Lịch sử từng tờ voucher (anh Vũ 28/12/2026: "tất cả phải có lịch sử"). Chỉ thêm dòng, không sửa, không xoá (trigger ở bang.ts).
// Hai nguồn: việc người bấm thì chỗ làm việc đó tự ghi (ghiSu); việc web tự thấy (mã được dùng trong ghi chú đơn, đơn huỷ làm mã mở lại, việc
// Cần xem mới) thì capNhatLichSu so lần tính này với lần trước rồi ghi phần khác.
import { posShortName } from '@/lib/shared/pos-short';
import { shownPhone } from '@/lib/shared/tim-ban-ghi';
import { BANG_DINH, coBangDinh } from '@/lib/voucher/bang';
import { laDonCho } from '@/lib/voucher/dinh';
import { locKhach, xemDuocDt } from '@/lib/voucher/dien-tu-kiem';
import { CAU, docDon, docShop, hepTheoNguoi, linkDon, maXem, napVoucher, posCua, thayPos, toTheoKhoa, type Nap, type NguoiXem } from '@/lib/voucher/so-lieu';
import { ms, ngayVn, soSdt, type KetQuaTo, type LoaiViec } from '@/lib/voucher/trang-thai';

export type ViecSu = 'kiem' | 'dinh' | 'go' | 'gan_don' | 'dung' | 'ghi_chu' | 'mo_lai' | 'viec' | 'viec_het' | 'tra_loi' | 'hoan_tac' | 'phat' | 'go_phat' | 'bo' | 'mo_to' | 'doi_han' | 'tao' | 'mo_anh' | 'kiem_sai' | 'huy' | 'sua_loai';
export type DongSu = { ma: string; bo?: number | null; viec: ViecSu; boi?: string | null; boiId?: string | null; don?: string | null; pos?: string | null; sdt?: string | null; ten?: string | null; chu?: string };
/** Người làm việc này, để ghi vào lịch sử. */
export const cuaAi = (u: NguoiXem) => ({ boi: u.displayName ?? null, boiId: u.userId ?? null });
export const mocGio = (now: number) => new Date(now).toISOString().slice(0, 23);

const COT = 'INSERT INTO voucher_su (ma,bo,luc,viec,boi,boi_id,don,pos,sdt,ten,chu)';
const giaTri = (d: DongSu, now: number) => [d.ma, d.bo ?? null, mocGio(now), d.viec, d.boi ?? null, d.boiId ?? null, d.don ?? null, d.pos ?? (d.don ? posCua(d.don) : null), d.sdt ?? null, d.ten ?? null, d.chu ?? ''];
/** Câu thêm một dòng. `khi` = điều kiện SQL (kèm giá trị) để dòng này chỉ có khi câu ghi đứng trước nó trong cùng batch đã ăn. */
export function cauSu(db: D1Database, d: DongSu, now: number, khi?: [string, ...(string | null)[]]): D1PreparedStatement {
  return khi ? db.prepare(`${COT} SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE ${khi[0]}`).bind(...giaTri(d, now), ...khi.slice(1)) : db.prepare(`${COT} VALUES (?,?,?,?,?,?,?,?,?,?,?)`).bind(...giaTri(d, now));
}

const daCo = new WeakMap<D1Database, Promise<void>>();
/**
 * Tạo bảng ở lần ghi đầu tiên sau khi lên bản, và chép những gì đang có (tờ đã phát, đã bỏ, ghi chú đơn có mã, câu đã trả lời) thành các dòng lịch sử
 * đầu tiên. Cả hai nằm trong một batch, chạy hai lần cùng lúc cũng chỉ chép một lần.
 */
export function damBao(db: D1Database, now = Date.now()): Promise<void> {
  const cu = daCo.get(db);
  if (cu) return cu;
  const p = (async () => {
    if (await coBangDinh(db)) return;
    await db.batch([...BANG_DINH.map((s) => db.prepare(s)), db.prepare(`${COT} SELECT ma,NULL,luc,viec,boi,NULL,don,substr(don,1,instr(don,':')-1),NULL,NULL,chu FROM (
      SELECT ma,phat_luc AS luc,'phat' AS viec,phat_boi AS boi,don_phat AS don,'' AS chu FROM voucher_ma WHERE don_phat IS NOT NULL AND phat_luc IS NOT NULL
      UNION ALL SELECT ma,bo_luc,'bo',bo_boi,NULL,COALESCE(bo_ly_do,'') FROM voucher_ma WHERE bo_luc IS NOT NULL
      UNION ALL SELECT v.ma,v.thay_luc,'ghi_chu','Web',v.don,'' FROM voucher_don v JOIN voucher_ma m ON m.ma=v.ma
      UNION ALL SELECT q.ma,q.luc,'tra_loi',q.boi,q.don,q.loai||'='||q.chon FROM voucher_quyet q JOIN voucher_ma m ON m.ma=q.ma
    ) WHERE NOT EXISTS (SELECT 1 FROM voucher_su) ORDER BY luc`)]);
    // Trạng thái đang có là mốc bắt đầu, không phải việc mới xảy ra.
    const nap = await napVoucher(db, now);
    if (nap) await ghiAnh(db, nap.ket.flatMap((k) => { const a = anhCua(k); return a === ANH_TRONG ? [] : [{ ma: k.to.ma, cu: null, moi: a, su: [] }]; }), now);
  })();
  daCo.set(db, p);
  p.catch(() => daCo.delete(db));
  return p;
}
/** Bản số ảo dựng lại bảng thì gọi hàm này. */
export const quenBang = (db: D1Database) => { daCo.delete(db); };
/** Ghi lịch sử. Lỗi ở đây không được làm hỏng việc chính (kiểm mã vẫn phải ra câu trả lời), chỉ để lại một dòng log. */
export async function ghiSu(db: D1Database, ds: DongSu[], now = Date.now()): Promise<void> {
  if (!ds.length) return;
  try { await damBao(db, now); await db.batch(ds.map((d) => cauSu(db, d, now))); } catch (error) { console.error('voucher: không ghi được lịch sử', error); }
}

// ----- Việc web tự thấy -----

type Anh = { doi: string; viec: string[] };
const anhCua = (k: KetQuaTo): string => JSON.stringify({ doi: k.tt !== 'doi' ? '' : k.donDoi?.id ?? 'cho', viec: [...new Set(k.viec.map((v) => `${v.loai}|${v.don.id}`))].sort() } satisfies Anh);
const ANH_TRONG = JSON.stringify({ doi: '', viec: [] } satisfies Anh);
type Doi = { ma: string; cu: string | null; moi: string; su: DongSu[] };
async function ghiAnh(db: D1Database, ds: Doi[], now: number) {
  // Hai lượt kéo đơn chạy song song cùng thấy một thay đổi: dòng lịch sử chỉ thêm khi "lần trước" còn đúng như lúc đọc, nên không bị ghi đôi.
  const cau = ds.flatMap((d) => [...d.su.map((s) => cauSu(db, s, now, ['(SELECT anh FROM voucher_nho WHERE ma=?) IS ?', d.ma, d.cu])),
    db.prepare('INSERT INTO voucher_nho (ma,anh) VALUES (?,?) ON CONFLICT(ma) DO UPDATE SET anh=excluded.anh WHERE anh IS ?').bind(d.ma, d.moi, d.cu)]);
  // Một tờ có tối đa vài câu; cắt theo tờ thì các câu của một tờ luôn chung một batch.
  for (let i = 0; i < cau.length;) { let j = Math.min(i + 90, cau.length); const het = ranh(ds); while (j < cau.length && !het.has(j)) j++; await db.batch(cau.slice(i, j)); i = j; }
}
/** Vị trí bắt đầu của từng tờ trong danh sách câu. */
const ranh = (ds: Doi[]) => { const s = new Set<number>(); let i = 0; for (const d of ds) { s.add(i); i += d.su.length + 1; } return s; };

/** So trạng thái vừa tính với lần trước, ghi phần khác vào lịch sử. `tay` = tờ người vừa bấm: việc hết hay mã đổi là do nút đó, đã có dòng riêng. */
export async function capNhatLichSu(db: D1Database, now = Date.now(), tay?: string): Promise<void> {
  try {
    await damBao(db, now);
    const nap = await napVoucher(db, now);
    if (!nap) return;
    const cu = new Map((await db.prepare('SELECT ma,anh FROM voucher_nho').all<{ ma: string; anh: string }>()).results.map((x) => [x.ma, x.anh]));
    const ds: Doi[] = [];
    for (const k of nap.ket) {
      const moi = anhCua(k), truoc = cu.get(k.to.ma) ?? null;
      if (moi === (truoc ?? ANH_TRONG)) continue;
      const a = JSON.parse(truoc ?? ANH_TRONG) as Anh, b = JSON.parse(moi) as Anh, su: DongSu[] = [], ma = k.to.ma, web = { ma, boi: 'Web' };
      if (a.doi !== b.doi && k.to.ma !== tay) {
        // Đính và gắn đơn đã có dòng riêng; còn lại là web đọc thấy mã trong ghi chú đơn.
        if (b.doi && b.doi !== 'cho' && b.doi !== k.dinh?.don) su.push({ ...web, viec: 'dung', don: b.doi });
        else if (!b.doi) { const d = nap.don.get(a.doi); su.push({ ...web, viec: 'mo_lai', don: a.doi === 'cho' ? null : a.doi, chu: d && [4, 5, 6, 7].includes(d.status) ? 'Đơn đã huỷ hoặc hoàn' : '' }); }
      }
      for (const v of b.viec) if (!a.viec.includes(v)) su.push({ ...web, viec: 'viec', don: donCua(v), chu: loaiCua(v) });
      if (k.to.ma !== tay) for (const v of a.viec) if (!b.viec.includes(v)) su.push({ ...web, viec: 'viec_het', don: donCua(v), chu: loaiCua(v) });
      ds.push({ ma, cu: truoc, moi, su });
    }
    await ghiAnh(db, ds, now);
  } catch (error) { console.error('voucher: không cập nhật được lịch sử', error); }
}
const loaiCua = (v: string) => v.slice(0, v.indexOf('|'));
const donCua = (v: string) => { const d = v.slice(v.indexOf('|') + 1); return laDonCho(d) ? null : d; };

// ----- Dòng thời gian của một tờ -----

export const TEN_VIEC: Record<LoaiViec, string> = {
  doc_sai: 'Mã ghi sai', hai_don: 'Một mã ghi ở 2 đơn', khong_ro: 'Chưa rõ là phát hay đổi quà', kem_hai: 'Chưa rõ đơn này có đổi quà không', khach_khac: 'Mã phát cho khách khác', qua_han: 'Đổi quà sau ngày hết hạn',
  chua_phat: 'Chưa ghi phát mà đã đổi quà', chua_qua: 'Chưa thấy ghi quà trong đơn', doi_huy: 'Đơn đổi quà đã huỷ hoặc hoàn', go_qua: 'Nhớ gỡ quà, hoặc hỏi trong gói có quà không', tinh_lai: 'Hỏi lại đơn này có quà không', da_bo: 'Tờ đã bỏ mà vẫn có người dùng',
  dinh_khac: 'Mã đã đính cho khách khác', cho_don: 'Đã đính mã mà chưa thấy đơn', sai_khach: 'Voucher dùng sai khách',
};
const NHAN: Record<ViecSu, { nhan: string; mau: 'tot' | 'luu_y' | 'xau' | 'thuong' }> = {
  kiem: { nhan: 'Kiểm mã', mau: 'thuong' }, dinh: { nhan: 'Đính cho khách', mau: 'tot' }, go: { nhan: 'Gỡ đính', mau: 'luu_y' }, gan_don: { nhan: 'Gắn vào đơn', mau: 'tot' }, dung: { nhan: 'Đã dùng, mã có trong ghi chú đơn', mau: 'tot' },
  ghi_chu: { nhan: 'Ghi chú đơn có mã này', mau: 'thuong' }, mo_lai: { nhan: 'Mã mở lại, dùng được tiếp', mau: 'luu_y' }, viec: { nhan: 'Cần xem', mau: 'xau' }, viec_het: { nhan: 'Không còn phải xem', mau: 'thuong' }, tra_loi: { nhan: 'Trả lời', mau: 'thuong' },
  hoan_tac: { nhan: 'Hoàn tác câu trả lời', mau: 'luu_y' }, phat: { nhan: 'Phát kèm gói hàng', mau: 'thuong' }, go_phat: { nhan: 'Gỡ chỗ phát', mau: 'luu_y' }, bo: { nhan: 'Bỏ tờ', mau: 'xau' }, mo_to: { nhan: 'Mở lại tờ đã bỏ', mau: 'luu_y' }, doi_han: { nhan: 'Đổi hạn dùng', mau: 'luu_y' },
  tao: { nhan: 'Tạo voucher', mau: 'tot' }, mo_anh: { nhan: 'Mở ảnh', mau: 'thuong' }, kiem_sai: { nhan: 'Kiểm mã, báo đỏ', mau: 'xau' }, huy: { nhan: 'Huỷ voucher', mau: 'xau' }, sua_loai: { nhan: 'Sửa loại voucher', mau: 'luu_y' },
};
/** Chữ riêng của voucher điện tử. */
const NHAN_DT: Record<string, string> = { dinh: 'Bấm Dùng', go: 'Gỡ, mã mở lại' };
export type SuXem = { id: number; luc: string; ngay: string; gio: string; viec: string; nhan: string; ai: string | null; khach: string | null; sdt: string | null; don: { so: string; pos: string; link: string | null } | null; chiTiet: string; mau: string };
export type LichSuTo = { to: string; ma: string; qua: string; dong: SuXem[] };
export const gioVn = (luc: string) => new Date(ms(luc) + 7 * 3600000).toISOString().slice(11, 16);
const NHIEU = 200;
type Dong = { id: number; luc: string; viec: string; boi: string | null; boi_id: string | null; don: string | null; pos: string | null; sdt: string | null; ten: string | null; chu: string };

export async function lichSuTo(db: D1Database, u: NguoiXem, khoa: string, now = Date.now()): Promise<LichSuTo | null> {
  const nap: Nap | null = await napVoucher(db, now), k = nap && toTheoKhoa(nap, khoa);
  if (!nap || !k) return null;
  const dong = (await coBangDinh(db))
    ? (await db.prepare(`SELECT id,luc,viec,boi,boi_id,don,pos,sdt,ten,chu FROM voucher_su WHERE ma=? OR (ma='' AND bo=?) ORDER BY id DESC LIMIT ${NHIEU}`).bind(k.to.ma, k.to.bo).all<Dong>()).results : [];
  const [don, shop] = await Promise.all([docDon(db, dong.flatMap((d) => (d.don ? [d.don] : []))), docShop(db)]);
  const thay = thayPos(u), hep = hepTheoNguoi(u);
  // Voucher điện tử: từng dòng theo đúng khách của dòng đó, người ngoài team không thấy khách và người làm.
  const sdtCua = (d: Dong) => soSdt(d.sdt ?? don.get(d.don ?? '')?.sdt), khach = k.dt ? await locKhach(db, u, dong.flatMap((d) => (d.pos && sdtCua(d) ? [{ pos: d.pos, sdt: sdtCua(d) }] : []))) : null, cuaMinh = !!k.dt && (await xemDuocDt(db, u, k));
  const duoc = (d: Dong) => (khach ? (d.pos && sdtCua(d) ? khach(d.pos, sdtCua(d)) || (cuaMinh && sdtCua(d) === k.dt!.sdt) : cuaMinh) : !hep && (!d.pos || thay(d.pos)));
  return {
    to: khoa, ma: cuaMinh ? nap.dauDu(k.to) : maXem(nap, u, k.to), qua: nap.bo.get(k.to.bo)?.ten ?? '',
    dong: dong.map((d) => {
      const cuaToi = !!d.boi_id && d.boi_id === u.userId, xem = cuaToi || duoc(d), o = d.don ? don.get(d.don) : undefined, n = NHAN[d.viec as ViecSu] ?? { nhan: d.viec, mau: 'thuong' };
      const so = d.don ? d.don.slice(d.don.indexOf(':') + 1) : '', sdt = d.sdt ?? o?.sdt ?? '', cau = d.viec === 'tra_loi' || d.viec === 'hoan_tac' ? CAU[d.chu] ?? '' : d.viec === 'viec' || d.viec === 'viec_het' ? TEN_VIEC[d.chu as LoaiViec] ?? '' : d.chu;
      return {
        id: d.id, luc: `${d.luc}Z`, ngay: ngayVn(d.luc), gio: gioVn(d.luc), viec: d.viec, nhan: (k.dt && NHAN_DT[d.viec]) || n.nhan, mau: n.mau, ai: d.boi === 'Web' && !d.boi_id ? 'Web' : xem ? d.boi : null,
        khach: xem && (d.ten || o) ? d.ten || o?.ten || 'Khách chưa có tên' : null, sdt: xem && sdt ? shownPhone(sdt, u.role) : null,
        don: xem && d.don && so ? { so, pos: posShortName(d.pos ?? ''), link: hep ? null : linkDon(shop, d.pos ?? '', so) } : null,
        // Lý do bỏ tờ và đổi hạn không có gì của khách, ai có trang cũng thấy.
        chiTiet: cau,
      };
    }),
  };
}
