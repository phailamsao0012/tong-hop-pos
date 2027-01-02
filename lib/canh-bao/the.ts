// Thẻ của cảnh báo tỉ lệ chốt Sale trong app (anh Vũ 02/01/2027: "Tỉ lệ chốt chưa làm giống mấy cái kia à"). Dùng đúng khuôn thẻ báo cáo kiểu B
// (lib/chat/the-bao-cao.ts) nên app đang có vẽ được, không phải phát bản mới. Các chỉ số khác vẫn gửi chữ. Phần thuần: số và người đã lọc quyền ở soanTin.
import { chuSo, giaTri, tenCb, type CanhBao, type SoNguoi } from '@/lib/canh-bao/luat';
import { cheSdt, type BaoCao, type BaoCaoDong, type BaoCaoO } from '@/lib/chat/the-bao-cao';
import { lienCua, MAX_DONG } from '@/lib/zalo/the-bao-cao';

/** "NV012 - Tên  Người SALE" → "NV012 Tên Người": đủ mã và tên, bỏ hậu tố bộ phận và khoảng trắng thừa. */
export const tenThe = (ten: string) => cheSdt(ten.replace(/\s+/g, ' ').trim().replace(/[\s-]+SALES?$/i, '').replace(/^(NV\d+)\s*-\s*/i, '$1 ')) || 'Chưa có tên';

/** bao: người bị báo mà người nhận được thấy, thấp nhất trước; minh: số của chính người nhận khi họ cũng bị báo. gio: "15:00". null = gửi chữ như cũ. */
export function theCanhBao(a: CanhBao, nguong: number, { bao = [], minh }: { bao?: readonly SoNguoi[]; minh?: SoNguoi }, ngay: string, gio: string): BaoCao | null {
  if (a.chiSo !== 'chot' || (!bao.length && !minh)) return null;
  const lien = lienCua(ngay, true), pos = a.pos.length === 1 ? a.pos[0] : undefined, sale = lien('sale', { pos });
  const soNhan = (n: SoNguoi) => chuSo(n.mau ?? 0, 0), hoSo = (n: SoNguoi) => lien('nhan-vien', { id: n.id, dept: a.boPhan, pos });
  const o: BaoCaoO[] = [
    ...(bao.length ? [{ nhan: `Dưới ${giaTri('chot', nguong)}`, so: `${bao.length} người`, den: sale }] : []),
    ...(minh ? [{ nhan: 'Của bạn', so: giaTri('chot', minh.v), phu: `${soNhan(minh)} số`, tt: 'xau' as const, do: true, den: hoSo(minh) }] : []),
  ];
  // Hai cột, không tách riêng cột số nhận: app Android chia đều bề ngang, ba cột thì tên bị cắt. so, phu, chip: cho app cũ không đọc bảng theo cột.
  const dong = bao.slice(0, MAX_DONG).map((n): BaoCaoDong => {
    const v = giaTri('chot', n.v);
    return { ten: tenThe(n.ten), so: v, phu: `${soNhan(n)} số`, chip: { t: `Chốt ${v}`, xau: true }, den: hoSo(n), c: [{ t: `${v} / ${soNhan(n)}`, sac: 'xau' }] };
  });
  return {
    v: 1, loai: 'canh-bao', ngay, tieuDe: bao.length ? tenCb(a) : 'Tỉ lệ chốt của bạn', phu: `${gio}, ${ngay.slice(8, 10)}/${ngay.slice(5, 7)}`,
    muc: [
      { id: 'so', kieu: 'o', ten: 'Số chính', o },
      ...(dong.length ? [{ id: 'chot-thap', kieu: 'dong' as const, ten: 'Nhân viên', dong, cot: ['Nhân viên', 'Chốt / số nhận'], ...(bao.length > MAX_DONG ? { ghiChu: `Còn ${bao.length - MAX_DONG} người` } : {}) }] : []),
    ],
    nut: [{ ten: 'Mở trang Sale', den: sale }],
  };
}
