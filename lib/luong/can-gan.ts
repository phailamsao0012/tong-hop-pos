// Danh sách "Cần gán" ở đầu bảng Lương (29/12/2026): ai có đơn trong tháng mà web chưa biết văn phòng hoặc chưa xếp được nhóm.
// Chỉ đọc từ bảng lương đã tính, không đổi số.
import type { DongHoaHong } from '@/lib/luong/hoa-hong-report';

export type DongCanGan<T> = { r: T; thieuVanPhong: boolean; thieuNhom: boolean };
type Can = Pick<DongHoaHong, 'ten' | 'vanPhong' | 'coChe' | 'chuaCoDon'>;

/** list: người có đơn cần gán, xếp theo tên; chuaCoDon: số người chưa có đơn tháng này mà cũng thiếu văn phòng (chỉ nhắc số đếm). */
export function canGan<T extends Can>(rows: T[]): { list: DongCanGan<T>[]; chuaCoDon: number } {
  const thieu = rows.map((r) => ({ r, thieuVanPhong: !r.vanPhong, thieuNhom: !r.coChe }));
  return {
    list: thieu.filter((x) => !x.r.chuaCoDon && (x.thieuVanPhong || x.thieuNhom)).sort((a, b) => a.r.ten.localeCompare(b.r.ten, 'vi')),
    chuaCoDon: thieu.filter((x) => x.r.chuaCoDon && x.thieuVanPhong).length,
  };
}
