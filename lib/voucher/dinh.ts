// Đính voucher cho khách và chế độ phát ngẫu nhiên (28/12/2026, docs/plans/2026-12-28-voucher-dinh-don). Hàm thuần, bọc ngoài các luật cũ ở trang-thai.ts:
// - Phát ngẫu nhiên: tờ chưa ghi phát là "khách đang giữ, không rõ ai"; đơn có mã trong ghi chú (có chữ ĐỔI hay không) là đã dùng ở đơn đó.
//   Riêng "KÈM + mã" vẫn là tờ bỏ kèm gói.
// - Đã đính cho khách thì mã là đã dùng ngay, kể cả khi chưa có đơn. Đơn gắn với nó huỷ hay hoàn thì mã mở lại như luật cũ.
import { conSong, ms, soSdt, tinhTo, type Bo, type Dinh, type Don, type DonCoMa, type KetQuaTo, type LoaiViec, type PhatDt, type To, type TraGiu, type TraQuyet } from '@/lib/voucher/trang-thai';

/** Đính quá chừng này ngày mà chưa thấy đơn thì vào Cần xem. */
export const NGAY_CHO_DON = 3;
/** Đơn lên trước lúc đính chừng này vẫn tự gắn: nhân viên hay lên đơn rồi mới đính, mà đơn về web trễ vài phút. */
export const PHUT_LUI = 30;
/** Đơn giả đứng thay cho "chưa có đơn" ở việc Cần xem: giữ đúng cửa hàng và khách để che theo quyền. */
export const donCho = (d: Dinh): Don => ({ id: `${d.pos}:dinh`, pos: d.pos, so: '', status: 1, tao: d.luc, sdt: d.sdt, ten: d.ten, net: 0, nguoi: d.boi ?? '', giaoLuc: null });
export const laDonCho = (don: string) => don.endsWith(':dinh');

export type ThemDinh = { ngauNhien: boolean; dinh: Dinh | null; donDinh: Don | null; now: number; /** Voucher điện tử: không có lúc phát, mã nằm trong ghi chú đơn là đã dùng; chỉ câu "không đổi" mới hỏi lại. */ dt?: PhatDt | null };

export function tinhToDinh(to: To, bo: Bo, cac: readonly DonCoMa[], phatTay: Don | null, quyet: TraQuyet, giu: TraGiu, homNay: string, x: ThemDinh): KetQuaTo {
  const { ngauNhien, now, dt } = x, ngau = ngauNhien ? { ngauNhien: true as const } : {};
  const ds: DonCoMa[] = ngauNhien ? cac.map((c) => ((c.kieu === null || (dt && c.kieu !== 'khong')) && c.don.id !== to.donPhat ? { ...c, kieu: 'doi' as const } : c)) : [...cac];
  const xong = (r: KetQuaTo): KetQuaTo => ({
    ...r, ...ngau,
    tt: ngauNhien && r.tt === 'chua' ? (homNay > bo.han ? 'qua_han' : 'giu') : r.tt,
    viec: ngauNhien ? r.viec.filter((v) => v.loai !== 'chua_phat') : r.viec,
  });
  const { dinh } = x;
  if (!dinh) return saiKhach(xong(tinhTo(to, bo, ds, phatTay, quyet, giu, homNay)), dt, quyet);

  const cungKhach = (d: Don) => !!soSdt(d.sdt) && soSdt(d.sdt) === dinh.sdt && d.pos === dinh.pos;
  const laDung = (c: DonCoMa) => c.kieu !== 'phat' && c.kieu !== 'khong' && quyet(to.ma, c.don.id, 'khong_ro') !== 'phat';
  const khac = ds.filter((c) => c.don.id !== dinh.don && c.don.id !== phatTay?.id && conSong(c.don) && laDung(c) && !cungKhach(c.don));
  // Đơn đã gắn mà web gỡ khỏi dữ liệu: chưa kết luận gì, vẫn là đã dùng.
  const chet = !!to.boLuc || (!!dinh.don && !!x.donDinh && !conSong(x.donDinh));
  // Chọn "Tính cho đơn này" ở việc "Mã đã đính cho khách khác": theo đơn đó chừng nào đơn còn sống.
  const nhuong = khac.some((c) => quyet(to.ma, c.don.id, 'dinh_khac') === 'cho'), con = !chet && !nhuong;
  const cuaMinh = ds.filter((c) => conSong(c.don) && laDung(c) && cungKhach(c.don) && c.don.id !== dinh.don);
  // Web tự gắn đơn đầu tiên, rồi nhân viên ghi mã vào đơn khác của chính khách đó: theo đơn có ghi mã.
  const boGan = con && dinh.tu === 'tu_dong' && cuaMinh.length > 0;

  const vao = ds.filter((c) => c.don.id !== dinh.don && !(con && khac.includes(c)));
  if (x.donDinh && !nhuong && !boGan) vao.push({ don: x.donDinh, kieu: 'doi', coQua: true });
  const cuaDinh = new Set([...(x.donDinh ? [x.donDinh.id] : []), ...cuaMinh.map((c) => c.don.id)]);
  // Đính lúc còn hạn, cho đúng khách này rồi: không hỏi lại hạn hay khách.
  const quyetMoi: TraQuyet = (m, d, l) => {
    if (con && cuaDinh.has(d)) { if (l === 'qua_han' || l === 'khach_khac') return 'cho'; if (l === 'khong_ro' && d === dinh.don) return undefined; }
    return quyet(m, d, l);
  };
  const r = xong(tinhTo(to, bo, vao, phatTay, quyetMoi, giu, homNay)), viec = [...r.viec];
  const them = (loai: LoaiViec, don: Don, donKhac: Don | null = null) => { viec.push({ loai, ma: to.ma, don, donKhac }); };
  if (!con) {
    if (nhuong && x.donDinh && conSong(x.donDinh) && !quyet(to.ma, x.donDinh.id, 'go_qua')) them('go_qua', x.donDinh);
    return saiKhach({ ...r, viec, dinh: null }, dt, quyet);
  }
  const don = r.donDoi ?? x.donDinh;
  for (const c of khac) {
    if (quyet(to.ma, c.don.id, 'dinh_khac') !== 'khong') them('dinh_khac', c.don, don ?? donCho(dinh));
    else if (!quyet(to.ma, c.don.id, 'go_qua')) them('go_qua', c.don);
  }
  if (!don && !dinh.don && now - ms(dinh.luc) > NGAY_CHO_DON * 86400000 && quyet(to.ma, donCho(dinh).id, 'cho_don') !== 'xem') them('cho_don', donCho(dinh));
  return saiKhach({ ...r, tt: 'doi', donDoi: don, viec, dinh }, dt, quyet);
}

/** Số điện thoại của khách đã dùng mã; rỗng khi chưa dùng hoặc đơn không có số. */
export const sdtDung = (k: KetQuaTo) => (k.tt === 'doi' ? k.dinh?.sdt || soSdt(k.donDoi?.sdt) : '');
/** Mã điện tử dùng ở khách khác người được cấp. */
export const dungSaiKhach = (k: KetQuaTo) => !!k.dt && !!sdtDung(k) && sdtDung(k) !== k.dt.sdt;
/** Đơn của khách khác ghi mã này: vẫn là đã dùng, báo ở Cần xem. Người bấm "Vẫn dùng" thì đã thấy câu đỏ rồi, chỉ nằm ở bộ lọc và lịch sử. */
function saiKhach(r: KetQuaTo, dt: PhatDt | null | undefined, quyet: TraQuyet): KetQuaTo {
  if (!dt) return r;
  const k = { ...r, dt };
  return !k.dinh && k.donDoi && dungSaiKhach(k) && quyet(dt.ma, k.donDoi.id, 'sai_khach') !== 'xem' ? { ...k, viec: [...k.viec, { loai: 'sai_khach', ma: dt.ma, don: k.donDoi, donKhac: null }] } : k;
}
